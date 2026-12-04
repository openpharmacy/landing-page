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

function show(href: string) {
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

describe("help BackLink", () => {
  it("returns from an article to the Help Center it was opened from", async () => {
    const user = userEvent.setup();
    history("/account", "/help", "/help/prescriptions-scripts/how-to-upload");
    const link = show("/help/prescriptions-scripts");
    expect(link).toHaveAttribute("href", "/help/prescriptions-scripts");
    await user.click(link);
    expect(traverseTo).toHaveBeenCalledWith("key-1");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("returns from the Help Center to a help page it was opened from", async () => {
    const user = userEvent.setup();
    history("/account", "/help/orders-delivery/track-order", "/help#contact");
    await user.click(show("/account"));
    expect(traverseTo).toHaveBeenCalledWith("key-1");
  });

  it("opens the category from an article opened in a new tab", async () => {
    const user = userEvent.setup();
    history("/help/prescriptions-scripts/how-to-upload");
    await user.click(show("/help/prescriptions-scripts"));
    expect(vi.mocked(router.replace).mock.calls[0]?.[0]).toBe(
      "/help/prescriptions-scripts",
    );
    expect(traverseTo).not.toHaveBeenCalled();
  });
});
