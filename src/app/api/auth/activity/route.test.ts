import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      h.store.has(name) ? { value: h.store.get(name) } : undefined,
  }),
}));

import { POST } from "./route";

beforeEach(() => h.store.clear());

describe("POST /api/auth/activity", () => {
  it("answers 204 for a signed-in user (the proxy notes the time)", async () => {
    h.store.set("op_session", "id-1");
    h.store.set("op_uid", "u-1");
    h.store.set("op_user", JSON.stringify({ email: "a@b.com" }));
    const res = await POST();
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
  });

  it("answers 401 with signIn when the session has ended", async () => {
    const res = await POST();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Not authenticated",
      signIn: true,
    });
  });
});
