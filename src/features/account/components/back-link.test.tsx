import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BackLink } from "./back-link";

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

function show(href?: string) {
  render(
    <RouterContext.Provider value={router}>
      <BackLink href={href} />
    </RouterContext.Provider>,
  );
  return screen.getByRole("link", { name: "Back" });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("account BackLink", () => {
  it("returns to the screen the page was opened from", async () => {
    const user = userEvent.setup();
    history("/account", "/account/settings", "/account/settings/management");
    await user.click(show("/account/settings"));
    expect(traverseTo).toHaveBeenCalledWith("key-1");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("opens the account hub, or the given page, when there is none", async () => {
    const user = userEvent.setup();
    history("/account/notifications");
    const link = show();
    expect(link).toHaveAttribute("href", "/account");
    await user.click(link);
    expect(vi.mocked(router.replace).mock.calls[0]?.[0]).toBe("/account");
  });
});
