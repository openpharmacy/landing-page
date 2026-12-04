import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

const h = vi.hoisted(() => ({ store: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      h.store.has(name) ? { value: h.store.get(name) } : undefined,
    set: (name: string, value: string) => {
      h.store.set(name, value);
    },
    delete: (name: string) => {
      h.store.delete(name);
    },
  }),
}));

const api = vi.hoisted(() => ({
  thirdPartyLogin: vi.fn(),
  refreshToken: vi.fn(),
}));
vi.mock("@/lib/api/op/identity", () => api);

import { NextRequest } from "next/server";

import { proxy } from "@/proxy";

import { POST as google } from "./route";

const CODE = "4/0AeanS0-code";

function post(body: unknown) {
  return new Request("http://localhost/api/auth/google/code", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const ID_TOKEN = `h.${Buffer.from(
  JSON.stringify({ sub: "g-1", given_name: "Gail", family_name: "Ng" }),
).toString("base64url")}.s`;

function googleAnswers(status: number, body: unknown) {
  const fetch = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const auth = {
  uid: "u-9",
  idToken: "id-9",
  refreshToken: "rt-9",
  email_verified: true,
  email: "g@b.com",
  name: "",
  surname: "",
  is_new_user: true,
};

const logged = () =>
  JSON.stringify(vi.mocked(console.error).mock.calls) +
  JSON.stringify(vi.mocked(console.warn).mock.calls);

beforeEach(() => {
  h.store.clear();
  h.store.set("op_device", "dev-1");
  api.thirdPartyLogin.mockReset();
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client-1");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret-1");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/auth/google/code", () => {
  it("exchanges the code for Google's ID token and signs in as /api/auth/google does", async () => {
    const fetch = googleAnswers(200, { id_token: ID_TOKEN });
    api.thirdPartyLogin.mockResolvedValue(auth);

    const res = await google(post({ code: CODE }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      user: { id: "u-9", email: "g@b.com", name: "Gail Ng" },
      isNewUser: true,
    });
    const sent = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(Object.fromEntries(sent.body as URLSearchParams)).toMatchObject({
      code: CODE,
      client_id: "client-1",
      client_secret: "secret-1",
      redirect_uri: "postmessage",
    });
    expect(api.thirdPartyLogin).toHaveBeenCalledWith(
      { provider: "google", id_token: ID_TOKEN },
      "dev-1",
    );
    expect(h.store.get("op_session")).toBe("id-9");
    expect(h.store.get("op_remember")).toBe("1");
    expect(JSON.parse(h.store.get("op_user") ?? "null")).toMatchObject({
      email: "g@b.com",
      name: "Gail",
      surname: "Ng",
    });
  });

  it("is not found until the server has the client secret and id", async () => {
    const fetch = googleAnswers(200, { id_token: ID_TOKEN });
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect((await google(post({ code: CODE }))).status).toBe(404);
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret-1");
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "");
    expect((await google(post({ code: CODE }))).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses a body that is not one code", async () => {
    const fetch = googleAnswers(200, { id_token: ID_TOKEN });
    for (const body of [{}, { code: "" }, { code: "a b" }, { code: 7 }]) {
      expect((await google(post(body))).status).toBe(400);
    }
    expect((await google(post({ code: "x".repeat(2049) }))).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
    expect(api.thirdPartyLogin).not.toHaveBeenCalled();
  });

  it("says Google sign-in failed when Google refuses the code, without logging it", async () => {
    googleAnswers(400, { error: "invalid_grant" });
    const res = await google(post({ code: CODE }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Google sign-in failed. Please try again.",
    });
    expect(api.thirdPartyLogin).not.toHaveBeenCalled();
    expect(h.store.has("op_session")).toBe(false);
    expect(logged()).toContain("invalid_grant");
    expect(logged()).not.toContain(CODE);
  });

  it("answers 502 when Google cannot be reached, and logs no code or token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    const res = await google(post({ code: CODE }));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: "The service is not available right now. Please try again.",
    });
    expect(logged()).not.toContain(CODE);
  });

  it("keeps the API's text when the API refuses Google's token", async () => {
    googleAnswers(200, { id_token: ID_TOKEN });
    api.thirdPartyLogin.mockRejectedValue(
      new ApiError({
        status: 400,
        message: "Invalid Credentials. Please try again.",
        code: "http_400",
      }),
    );
    const res = await google(post({ code: CODE }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Invalid Credentials. Please try again.",
    });
    expect(logged()).not.toContain(ID_TOKEN);
  });

  it("cannot be posted to from another site", async () => {
    const res = await proxy(
      new NextRequest("http://localhost/api/auth/google/code", {
        method: "POST",
        headers: { "sec-fetch-site": "cross-site" },
        body: JSON.stringify({ code: CODE }),
      }),
    );
    expect(res.status).toBe(403);
  });
});
