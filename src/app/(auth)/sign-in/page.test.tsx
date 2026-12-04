import { isValidElement, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import SignInPage from "./page";

type Options = {
  next: string | null;
  idleMinutes: number | null;
  googleCode: boolean;
};

async function options(params: Record<string, string>): Promise<Options> {
  const page = await SignInPage({ searchParams: Promise.resolve(params) });
  const child = (page as ReactElement<{ children: unknown }>).props.children;
  if (!isValidElement(child)) throw new Error("no sign-in options");
  return child.props as Options;
}

afterEach(() => vi.unstubAllEnvs());

describe("/sign-in", () => {
  it("passes the idle limit on when the session ended for being idle", async () => {
    expect(await options({ reason: "idle", next: "/home" })).toEqual({
      next: "/home",
      idleMinutes: 15,
      googleCode: false,
    });
    vi.stubEnv("OP_IDLE_TIMEOUT_MINUTES", "1");
    expect((await options({ reason: "idle" })).idleMinutes).toBe(1);
  });

  it("says nothing for any other visit, and keeps only a safe next", async () => {
    expect(await options({ next: "https://evil.example" })).toEqual({
      next: null,
      idleMinutes: null,
      googleCode: false,
    });
    expect((await options({ reason: "expired" })).idleMinutes).toBeNull();
  });

  it("uses our own Google button once the server has Google's client secret", async () => {
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect((await options({})).googleCode).toBe(false);
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret-1");
    expect((await options({})).googleCode).toBe(true);
  });
});
