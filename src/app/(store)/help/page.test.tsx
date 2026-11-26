import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ session: null as null | { uid: string } }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => h.session }));

import HelpCenterPage from "./page";

beforeEach(() => {
  h.session = null;
});

const backHref = async () =>
  ((await HelpCenterPage()) as ReactElement<{ backHref: string }>).props
    .backHref;

describe("/help", () => {
  it("falls back to the landing page for a guest", async () => {
    expect(await backHref()).toBe("/");
  });

  it("falls back to Account for a signed-in user", async () => {
    h.session = { uid: "u-1" };
    expect(await backHref()).toBe("/account");
  });
});
