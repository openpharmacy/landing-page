import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthSplit } from "./auth-split";

vi.mock("next/navigation", () => ({ usePathname: () => "/sign-in" }));

const traverseTo = vi.fn((key: string) => ({
  committed: Promise.resolve(key),
  finished: Promise.resolve(key),
}));

function history(...paths: string[]) {
  const entries = paths.map((path, index) => ({
    url: `http://localhost${path}`,
    index,
    key: `key-${index}`,
  }));
  vi.stubGlobal("navigation", {
    entries: () => entries,
    currentEntry: entries.at(-1),
    traverseTo,
  });
}

const router = {
  push: vi.fn(),
  replace: vi.fn(),
  prefetch: vi.fn(() => Promise.resolve()),
} as unknown as NextRouter;

function show(props: Partial<Parameters<typeof AuthSplit>[0]> = {}) {
  render(
    <RouterContext.Provider value={router}>
      <AuthSplit hero={null} {...props}>
        <h1>Form</h1>
      </AuthSplit>
    </RouterContext.Provider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("AuthSplit", () => {
  it("has one Back on phones and desktop, to the landing page by default", async () => {
    const user = userEvent.setup();
    history("/", "/sign-in");
    show();
    expect(screen.queryByRole("link", { name: /Back to home/ })).toBeNull();
    const back = screen.getByRole("link", { name: "Back" });
    expect(back).toHaveAttribute("href", "/");
    expect(back).toHaveClass("inline-flex", "lg:inline-flex");
    await user.click(back);
    expect(traverseTo).toHaveBeenCalledWith("key-0");
  });

  it("opens its page when the screen before was signed in", async () => {
    const user = userEvent.setup();
    history("/account/privacy", "/sign-in?next=%2Faccount%2Fprivacy");
    show();
    await user.click(screen.getByRole("link", { name: "Back" }));
    expect(traverseTo).not.toHaveBeenCalled();
    expect(vi.mocked(router.replace).mock.calls[0]?.[0]).toBe("/");
  });

  it("shows Back on phones only, or not at all", () => {
    history("/sign-up/google");
    show({ showBack: false, showMobileBack: true });
    expect(screen.getByRole("link", { name: "Back" })).toHaveClass(
      "inline-flex",
      "lg:hidden",
    );
  });

  it("can have no Back", () => {
    history("/sign-up/done");
    show({ showBack: false });
    expect(screen.queryByRole("link", { name: "Back" })).toBeNull();
  });
});
