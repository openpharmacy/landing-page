import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BackCircle } from "./back-circle";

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

function show() {
  render(
    <RouterContext.Provider value={router}>
      <BackCircle href="/scripts" label="Back" />
    </RouterContext.Provider>,
  );
  return screen.getByRole("link", { name: "Back" });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BackCircle", () => {
  it("returns from a script opened on Home to Home", async () => {
    const user = userEvent.setup();
    history("/home", "/scripts/detail?id=9ae19320a7e8888f");
    const link = show();
    expect(link).toHaveAttribute("href", "/scripts");
    await user.click(link);
    expect(traverseTo).toHaveBeenCalledWith("key-0");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("opens My Scripts for a script opened in a new tab", async () => {
    const user = userEvent.setup();
    history("/scripts/detail?id=9ae19320a7e8888f");
    await user.click(show());
    expect(vi.mocked(router.replace).mock.calls[0]?.[0]).toBe("/scripts");
  });
});
