import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LeaveHelpLink, leaveHelp } from "./leave-help-link";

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
      <LeaveHelpLink href={href} />
    </RouterContext.Provider>,
  );
  return screen.getByRole("link", { name: "Back" });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("leaveHelp", () => {
  it("goes back past the help pages to the page before them", () => {
    history("/home", "/account", "/help", "/help/orders-delivery", "/help");
    expect(leaveHelp()).toBe(true);
    expect(traverseTo).toHaveBeenLastCalledWith("key-1");
    history("/scripts?filter=active", "/help#contact");
    expect(leaveHelp()).toBe(true);
    expect(traverseTo).toHaveBeenLastCalledWith("key-0");
    history("/account", "/help", "/help/search?q=order", "/help");
    expect(leaveHelp()).toBe(true);
    expect(traverseTo).toHaveBeenLastCalledWith("key-0");
  });

  it("stays when the tab has no page from this site before the Help Center", () => {
    history("/help");
    expect(leaveHelp()).toBe(false);
    history("/help/account-security", "/help");
    expect(leaveHelp()).toBe(false);
    expect(traverseTo).not.toHaveBeenCalled();
  });

  it("stays when the browser has no Navigation API", () => {
    vi.stubGlobal("navigation", undefined);
    expect(leaveHelp()).toBe(false);
  });

  it("does not report a cancelled trip back", async () => {
    history("/home", "/help");
    const cancelled = () =>
      Promise.reject(new DOMException("aborted", "AbortError"));
    traverseTo.mockReturnValueOnce({
      committed: cancelled(),
      finished: cancelled(),
    });
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    expect(leaveHelp()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe("LeaveHelpLink", () => {
  it("goes back through the history to the page before the Help Center", async () => {
    const user = userEvent.setup();
    history("/scripts", "/help", "/help/orders-delivery", "/help");
    await user.click(show("/account"));
    expect(traverseTo).toHaveBeenCalledWith("key-0");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("goes to the same page on a second click before the page changes", async () => {
    const user = userEvent.setup();
    history("/home", "/scripts", "/help");
    await user.dblClick(show("/account"));
    expect(traverseTo.mock.calls).toEqual([["key-1"], ["key-1"]]);
  });

  it("opens its own page when there is nothing to go back to", async () => {
    const user = userEvent.setup();
    history("/help");
    const link = show("/account");
    expect(link).toHaveAttribute("href", "/account");
    await user.click(link);
    expect(vi.mocked(router.push).mock.calls[0]?.[0]).toBe("/account");
    expect(traverseTo).not.toHaveBeenCalled();
  });
});
