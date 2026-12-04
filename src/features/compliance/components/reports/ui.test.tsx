import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PageTitleRow } from "./ui";

const traverseTo = vi.fn((key: string) => ({
  committed: Promise.resolve(key),
  finished: Promise.resolve(key),
}));

const router = {
  push: vi.fn(),
  replace: vi.fn(),
  prefetch: vi.fn(() => Promise.resolve()),
} as unknown as NextRouter;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("PageTitleRow", () => {
  it("has a Back on phones and desktop to the screen before, else backHref", async () => {
    const user = userEvent.setup();
    const entries = ["/home", "/compliance/vitals"].map((path, index) => ({
      url: `http://localhost${path}`,
      index,
      key: `key-${index}`,
    }));
    vi.stubGlobal("navigation", {
      entries: () => entries,
      currentEntry: entries[1],
      traverseTo,
    });
    render(
      <RouterContext.Provider value={router}>
        <PageTitleRow title="Health Vitals" backHref="/compliance" />
      </RouterContext.Provider>,
    );
    const backs = screen.getAllByRole("link", { name: "Back" });
    expect(backs).toHaveLength(2);
    for (const back of backs) {
      expect(back).toHaveAttribute("href", "/compliance");
    }
    await user.click(backs[0]!);
    expect(traverseTo).toHaveBeenCalledWith("key-0");
    expect(router.push).not.toHaveBeenCalled();
  });
});
