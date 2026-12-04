import { NextRequest, NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const identity = vi.hoisted(() => ({
  refreshToken: vi.fn(),
  signout: vi.fn(),
}));
vi.mock("@/lib/api/op/identity", () => identity);
const mode = vi.hoisted(() => ({ mock: false }));
vi.mock("@/config/env", () => ({
  get isMockingEnabled() {
    return mode.mock;
  },
}));

import { SESSION_COOKIES } from "@/lib/auth/session";

import { proxy } from "./proxy";

const idToken = (secondsLeft: number) =>
  `x.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + secondsLeft })).toString("base64url")}.y`;

const PROFILE = JSON.stringify({
  email: "zoe+1@example.com",
  name: 'Zoë "Z" 100%; =',
  surname: "Nguyễn Thị Ánh",
  emailVerified: true,
});

function signedIn(remember?: string, user?: string) {
  const cookies = [
    `op_session=${idToken(60)}`,
    "op_refresh=rt-1",
    "op_uid=u-1",
    "op_device=dev-1",
    ...(remember ? [`op_remember=${remember}`] : []),
    ...(user ? [`op_user=${encodeURIComponent(user)}`] : []),
  ];
  return new NextRequest("http://localhost/home", {
    headers: { cookie: cookies.join("; ") },
  });
}

const forwarded = (res: Response) => {
  const cookies = new NextRequest("http://localhost/", {
    headers: { cookie: res.headers.get("x-middleware-request-cookie") ?? "" },
  }).cookies;
  const set = new NextResponse(null, {
    headers: res.headers
      .getSetCookie()
      .map((line): [string, string] => ["set-cookie", line]),
  }).cookies;
  for (const cookie of set.getAll()) cookies.set(cookie);
  return cookies;
};

const request = (method: string, headers: Record<string, string> = {}) =>
  new NextRequest("http://localhost/api/auth/login", { method, headers });

describe("proxy", () => {
  it("refuses a cross-site POST to the BFF", async () => {
    const byFetchSite = await proxy(
      request("POST", { "sec-fetch-site": "cross-site" }),
    );
    expect(byFetchSite.status).toBe(403);
    const byOrigin = await proxy(
      request("POST", { origin: "https://evil.example" }),
    );
    expect(byOrigin.status).toBe(403);
  });

  it("lets this site's pages and header-less clients through", async () => {
    const cases: Record<string, string>[] = [
      { "sec-fetch-site": "same-origin" },
      { origin: "http://localhost" },
      {},
    ];
    for (const headers of cases) {
      const res = await proxy(request("POST", headers));
      expect(res.status).toBe(200);
    }
  });

  it("behind a proxy, compares Origin with the host the browser used", async () => {
    const behind = (headers: Record<string, string>) =>
      proxy(
        new NextRequest("http://localhost:8080/api/auth/login", {
          method: "POST",
          headers,
        }),
      );
    const host = { "x-forwarded-host": "app.example.com" };
    expect(
      (await behind({ ...host, origin: "https://app.example.com" })).status,
    ).toBe(200);
    expect(
      (await behind({ ...host, origin: "https://evil.example" })).status,
    ).toBe(403);
    expect(
      (
        await behind({
          host: "app.example.com",
          origin: "https://app.example.com",
        })
      ).status,
    ).toBe(200);
    expect((await behind({ ...host, origin: "null" })).status).toBe(403);
  });

  it("issues a device id on the first request", async () => {
    const res = await proxy(request("GET"));
    expect(res.cookies.get("op_device")?.value).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.cookies.get("op_device")?.httpOnly).toBe(true);
  });

  it("sends guests away from the account pages", async () => {
    const res = await proxy(
      new NextRequest("http://localhost/account/profile"),
    );
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost/sign-in?next=%2Faccount%2Fprofile",
    );
  });

  it("keeps a page's query in next, e.g. which script", async () => {
    const res = await proxy(
      new NextRequest("http://localhost/scripts/detail?id=0a5e21f9c5c32a0b"),
    );
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost/sign-in?next=%2Fscripts%2Fdetail%3Fid%3D0a5e21f9c5c32a0b",
    );
  });

  it("sends guests from the hidden screens to sign in only when they are shown", async () => {
    const hidden = await proxy(new NextRequest("http://localhost/scheduler"));
    expect(hidden.status).toBe(200);
    const shown = await proxy(
      new NextRequest("http://localhost/compliance/vitals", {
        headers: { cookie: "op_hidden_screens=1" },
      }),
    );
    expect(shown.status).toBe(307);
    expect(shown.headers.get("location")).toBe(
      "http://localhost/sign-in?next=%2Fcompliance%2Fvitals",
    );
  });

  it("leaves the public pages and the API alone", async () => {
    for (const path of [
      "/",
      "/help",
      "/sign-in",
      "/scriptsx",
      "/api/scripts/sync",
    ]) {
      const res = await proxy(new NextRequest(`http://localhost${path}`));
      expect(res.status).toBe(200);
    }
  });

  it("sends guests from the signed-in home to the landing page", async () => {
    const guest = await proxy(new NextRequest("http://localhost/home?x=1"));
    expect(guest.status).toBe(307);
    expect(guest.headers.get("location")).toBe("http://localhost/");
    expect(guest.cookies.get("op_device")?.value).toMatch(/^[0-9a-f-]{36}$/);

    const user = await proxy(
      new NextRequest("http://localhost/home", {
        headers: { cookie: `op_session=${idToken(3600)}` },
      }),
    );
    expect(user.status).toBe(200);

    for (const path of ["/homepage", "/home-x"]) {
      const res = await proxy(new NextRequest(`http://localhost${path}`));
      expect(res.status).toBe(200);
    }
  });

  it("renews the whole session with the lifetime chosen at sign-in", async () => {
    identity.refreshToken.mockResolvedValue({
      userId: "u-1",
      idToken: "id-2",
      refreshToken: "rt-2",
    });
    const values = {
      op_session: "id-2",
      op_refresh: "rt-2",
      op_uid: "u-1",
      op_remember: "1",
    };
    const renewed = [...Object.keys(values), "op_user"];

    const remembered = await proxy(signedIn("1", PROFILE));
    const page = forwarded(remembered);
    for (const [name, value] of Object.entries(values)) {
      expect(remembered.cookies.get(name)?.value).toBe(value);
      expect(page.get(name)?.value).toBe(value);
    }
    for (const name of renewed) {
      expect(remembered.cookies.get(name)?.maxAge).toBe(2592000);
    }

    const browserOnly = await proxy(signedIn("0", PROFILE));
    expect(browserOnly.cookies.get("op_remember")?.value).toBe("0");
    for (const name of renewed) {
      expect(browserOnly.cookies.get(name)?.value).toBeTruthy();
      expect(browserOnly.cookies.get(name)?.maxAge).toBeUndefined();
      expect(browserOnly.cookies.get(name)?.expires).toBeUndefined();
    }

    const legacy = await proxy(signedIn());
    expect(legacy.cookies.get("op_refresh")?.maxAge).toBe(2592000);
    expect(legacy.cookies.get("op_remember")?.value).toBe("1");
    expect(legacy.cookies.get("op_remember")?.maxAge).toBe(2592000);
    expect(legacy.cookies.get("op_user")).toBeUndefined();
  });

  it('keeps the profile in op_user, a "%" included', async () => {
    identity.refreshToken.mockResolvedValue({
      userId: "u-1",
      idToken: "id-2",
      refreshToken: "rt-2",
    });
    const res = await proxy(signedIn("1", PROFILE));
    for (const value of [
      res.cookies.get("op_user")?.value,
      forwarded(res).get("op_user")?.value,
    ]) {
      expect(JSON.parse(value ?? "")).toEqual(JSON.parse(PROFILE));
    }
  });

  it("takes the user id from the refresh answer when it differs", async () => {
    identity.refreshToken.mockResolvedValue({
      userId: "u-2",
      idToken: "id-2",
      refreshToken: "rt-2",
    });
    const res = await proxy(signedIn("1", PROFILE));
    expect(res.cookies.get("op_uid")?.value).toBe("u-2");
    expect(forwarded(res).get("op_uid")?.value).toBe("u-2");
  });

  it("clears every session cookie when the refresh is refused", async () => {
    identity.refreshToken.mockRejectedValue({ status: 400 });
    const res = await proxy(signedIn("0", PROFILE));
    for (const name of SESSION_COOKIES) {
      expect(res.cookies.get(name)?.value).toBe("");
    }
    expect(res.status).toBe(307);
  });
});

describe("proxy: idle sign-out", () => {
  const MINUTE = 60_000;
  const NOW = new Date("2026-11-25T10:00:00Z").getTime();

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    identity.signout.mockReset();
    identity.refreshToken.mockReset();
  });

  function visit(
    path: string,
    {
      idleMs,
      method = "GET",
      headers = {},
      remember,
    }: {
      idleMs?: number;
      method?: string;
      headers?: Record<string, string>;
      remember?: string;
    } = {},
  ) {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    const cookies = [
      `op_session=${idToken(3600)}`,
      "op_refresh=rt-1",
      "op_uid=u-1",
      "op_device=dev-1",
      `op_user=${encodeURIComponent(PROFILE)}`,
      ...(remember ? [`op_remember=${remember}`] : []),
      ...(idleMs === undefined ? [] : [`op_active=${NOW - idleMs}`]),
    ];
    return new NextRequest(`http://localhost${path}`, {
      method,
      headers: { ...headers, cookie: cookies.join("; ") },
    });
  }

  const navigate = {
    "sec-fetch-mode": "navigate",
    "sec-fetch-dest": "document",
  };

  it("after 15 minutes, clears the session and sends a page to sign in with the reason", async () => {
    const res = await proxy(
      visit("/scripts/detail?id=0a5e21f9c5c32a0b", {
        idleMs: 15 * MINUTE,
        headers: navigate,
      }),
    );
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost/sign-in?next=%2Fscripts%2Fdetail%3Fid%3D0a5e21f9c5c32a0b&reason=idle",
    );
    for (const name of SESSION_COOKIES) {
      expect(res.cookies.get(name)?.value).toBe("");
    }
    expect(res.cookies.get("op_device")).toBeUndefined();
    expect(identity.signout).not.toHaveBeenCalled();
  });

  it("says why on the pages a guest may see too, Home and Help included", async () => {
    for (const [path, next] of [
      ["/home", "%2Fhome"],
      ["/help?topic=1", "%2Fhelp%3Ftopic%3D1"],
      ["/", "%2F"],
    ]) {
      const res = await proxy(visit(path, { idleMs: 20 * MINUTE }));
      expect(res.headers.get("location")).toBe(
        `http://localhost/sign-in?next=${next}&reason=idle`,
      );
    }
  });

  it("opens sign-in and sign-up as they are, signed out", async () => {
    for (const path of ["/sign-in", "/sign-in/email?next=/home", "/sign-up"]) {
      const res = await proxy(visit(path, { idleMs: 20 * MINUTE }));
      expect(res.status).toBe(200);
      expect(res.cookies.get("op_session")?.value).toBe("");
      expect(forwarded(res).get("op_session")?.value).toBeFalsy();
    }
  });

  it("lets an API call go on without the session, so the route answers 401", async () => {
    const res = await proxy(
      visit("/api/scripts/hide", { idleMs: 16 * MINUTE, method: "POST" }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    const page = forwarded(res);
    for (const name of SESSION_COOKIES) {
      expect(page.get(name)?.value).toBeFalsy();
      expect(res.cookies.get(name)?.value).toBe("");
    }
  });

  it("lets a sign-in from an idle session start from a clean slate", async () => {
    for (const route of ["login", "register", "google", "apple"]) {
      const res = await proxy(
        visit(`/api/auth/${route}`, { idleMs: 20 * MINUTE, method: "POST" }),
      );
      expect(res.status).toBe(200);
      expect(forwarded(res).get("op_session")?.value).toBeFalsy();
    }
  });

  it("keeps a session used within the limit", async () => {
    const res = await proxy(visit("/scripts", { idleMs: 15 * MINUTE - 1000 }));
    expect(res.status).toBe(200);
    expect(forwarded(res).get("op_session")).toBeDefined();
  });

  it("does not renew the token of an idle session", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    const req = new NextRequest("http://localhost/api/auth/me", {
      headers: {
        cookie: `op_session=${idToken(60)}; op_refresh=rt-1; op_uid=u-1; op_active=${NOW - 30 * MINUTE}`,
      },
    });
    await proxy(req);
    expect(identity.refreshToken).not.toHaveBeenCalled();
  });

  it("counts page loads and the user's changes as activity", async () => {
    const cases = [
      visit("/home", { idleMs: MINUTE, headers: navigate }),
      visit("/help", { idleMs: MINUTE, headers: { accept: "text/html" } }),
      visit("/api/auth/activity", { idleMs: MINUTE, method: "POST" }),
      visit("/api/scripts/note", { idleMs: MINUTE, method: "PUT" }),
      visit("/api/scripts/x", { idleMs: MINUTE, method: "DELETE" }),
    ];
    for (const req of cases) {
      const res = await proxy(req);
      expect(res.cookies.get("op_active")?.value).toBe(String(NOW));
      expect(res.cookies.get("op_active")?.httpOnly).toBe(true);
      expect(res.cookies.get("op_active")?.maxAge).toBe(2592000);
      expect(forwarded(res).get("op_active")?.value).toBe(String(NOW));
    }
  });

  it("keeps op_active as long as the session, the browser session without Remember me", async () => {
    const res = await proxy(
      visit("/home", { idleMs: MINUTE, headers: navigate, remember: "0" }),
    );
    expect(res.cookies.get("op_active")?.value).toBe(String(NOW));
    expect(res.cookies.get("op_active")?.maxAge).toBeUndefined();
  });

  it("does not count background calls, prefetches or the router's own fetches", async () => {
    const fetchMode = { "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
    const cases = [
      visit("/api/app/version", { idleMs: MINUTE }),
      visit("/api/scripts/sync", { idleMs: MINUTE, method: "POST" }),
      visit("/api/auth/me", { idleMs: MINUTE }),
      visit("/api/auth/email-status", { idleMs: MINUTE }),
      visit("/scripts", { idleMs: MINUTE, headers: fetchMode }),
      visit("/scripts", { idleMs: MINUTE }),
      visit("/home", {
        idleMs: MINUTE,
        headers: { ...navigate, "sec-purpose": "prefetch;prerender" },
      }),
      visit("/home", {
        idleMs: MINUTE,
        headers: { accept: "text/html", purpose: "prefetch" },
      }),
    ];
    for (const req of cases) {
      const res = await proxy(req);
      expect(res.cookies.get("op_active")).toBeUndefined();
    }
  });

  it("starts counting a session from before op_active, in mock mode's demo too", async () => {
    const before = await proxy(visit("/api/auth/me"));
    expect(before.status).toBe(200);
    expect(before.cookies.get("op_active")?.value).toBe(String(NOW));

    mode.mock = true;
    const demo = await proxy(
      new NextRequest("http://localhost/home", {
        headers: { cookie: "op_session=demo" },
      }),
    );
    mode.mock = false;
    expect(demo.status).toBe(200);
    expect(demo.cookies.get("op_active")?.value).toBe(String(NOW));

    const garbled = await proxy(
      new NextRequest("http://localhost/home", {
        headers: { cookie: `op_session=${idToken(3600)}; op_active=soon` },
      }),
    );
    expect(garbled.status).toBe(200);
    expect(garbled.cookies.get("op_active")?.value).toBe(String(NOW));
  });

  it("takes the limit from OP_IDLE_TIMEOUT_MINUTES, 15 when it is not a whole number", async () => {
    vi.stubEnv("OP_IDLE_TIMEOUT_MINUTES", "1");
    expect((await proxy(visit("/home", { idleMs: MINUTE }))).status).toBe(307);
    expect(
      (await proxy(visit("/home", { idleMs: MINUTE - 1000 }))).status,
    ).toBe(200);

    for (const value of ["", "0", "-5", "1.5", "abc"]) {
      vi.stubEnv("OP_IDLE_TIMEOUT_MINUTES", value);
      expect(
        (await proxy(visit("/home", { idleMs: 14 * MINUTE }))).status,
      ).toBe(200);
      expect(
        (await proxy(visit("/home", { idleMs: 15 * MINUTE }))).status,
      ).toBe(307);
    }
  });

  it("still refuses a cross-site POST from an idle session", async () => {
    const res = await proxy(
      visit("/api/auth/activity", {
        idleMs: MINUTE,
        method: "POST",
        headers: { "sec-fetch-site": "cross-site" },
      }),
    );
    expect(res.status).toBe(403);
    expect(res.cookies.get("op_active")).toBeUndefined();
  });
});
