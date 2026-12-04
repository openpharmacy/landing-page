import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConnectAslFlow } from "./connect-asl-flow";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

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

describe("Connect ASL", () => {
  it("goes Back to the screen before it, one step back from the form", async () => {
    const user = userEvent.setup();
    const entries = ["/home", "/scripts/connect-asl"].map((path, index) => ({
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
        <ConnectAslFlow />
      </RouterContext.Provider>,
    );

    const backs = screen.getAllByRole("link", { name: "Back" });
    expect(backs).toHaveLength(2);
    for (const back of backs) expect(back).toHaveAttribute("href", "/scripts");
    await user.click(backs[0]!);
    expect(traverseTo).toHaveBeenCalledWith("key-0");

    await user.click(screen.getByRole("button", { name: "Connect ASL Now" }));
    expect(screen.queryByRole("link", { name: "Back" })).toBeNull();
    const steps = screen.getAllByRole("button", { name: "Back" });
    expect(steps).toHaveLength(2);
    await user.click(steps[1]!);
    expect(
      screen.getByRole("heading", { name: "Connect ASL" }),
    ).toBeInTheDocument();
    expect(traverseTo).toHaveBeenCalledTimes(1);
  });
});
