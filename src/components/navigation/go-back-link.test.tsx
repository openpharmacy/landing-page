import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GoBackLink } from "./go-back-link";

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
      <GoBackLink href={href} className="back">
        Back
      </GoBackLink>
    </RouterContext.Provider>,
  );
  return screen.getByRole("link", { name: "Back" });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GoBackLink", () => {
  it("is a link to the parent screen", () => {
    history("/help");
    const link = show("/help/orders-delivery");
    expect(link).toHaveAttribute("href", "/help/orders-delivery");
    expect(link).toHaveClass("back");
  });

  it("goes back through the history to the screen before", async () => {
    const user = userEvent.setup();
    history("/home", "/scripts/detail?id=ab12");
    await user.click(show("/scripts"));
    expect(traverseTo).toHaveBeenCalledWith("key-0");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("opens the parent in place of this screen when there is nothing to go back to", async () => {
    const user = userEvent.setup();
    history("/scripts/detail?id=ab12");
    await user.click(show("/scripts"));
    expect(vi.mocked(router.replace).mock.calls[0]?.[0]).toBe("/scripts");
    expect(router.push).not.toHaveBeenCalled();
    expect(traverseTo).not.toHaveBeenCalled();
  });

  it("opens the parent rather than step back across a sign-in", async () => {
    const user = userEvent.setup();
    history("/sign-in", "/account/privacy");
    await user.click(show("/account"));
    expect(vi.mocked(router.replace).mock.calls[0]?.[0]).toBe("/account");
    expect(traverseTo).not.toHaveBeenCalled();
  });

  it("adds the parent as a new screen without the Navigation API", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("navigation", undefined);
    await user.click(show("/scripts"));
    expect(vi.mocked(router.push).mock.calls[0]?.[0]).toBe("/scripts");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("goes back once on a double click", async () => {
    const user = userEvent.setup();
    history("/home", "/scripts", "/scripts/detail?id=ab12");
    await user.dblClick(show("/scripts"));
    expect(traverseTo.mock.calls).toEqual([["key-1"]]);
    vi.clearAllMocks();
    history("/scripts/detail?id=ab12");
    await user.dblClick(screen.getByRole("link", { name: "Back" }));
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it("drops the rest of a double click or double tap on the screen it went back to", () => {
    const t0 = performance.now() + 10_000;
    const now = vi.spyOn(performance, "now");
    history("/help", "/help/orders-delivery");
    const link = show("/help");
    const card = vi.fn();
    const other = document.createElement("button");
    other.addEventListener("click", card);
    document.body.append(other);
    const click = (
      ms: number,
      target: Element,
      { detail = 1, tap = false, x = 20, y = 20 } = {},
    ) => {
      now.mockReturnValue(t0 + ms);
      const event = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        detail,
        clientX: x,
        clientY: y,
      });
      Object.defineProperty(event, "pointerType", {
        value: tap ? "touch" : "mouse",
      });
      target.dispatchEvent(event);
    };

    click(0, link, { tap: true });
    expect(traverseTo).toHaveBeenCalledTimes(1);
    click(150, other, { detail: 2 });
    click(300, other, { tap: true, x: 30, y: 26 });
    expect(card).not.toHaveBeenCalled();
    click(350, other, { tap: true, x: 300, y: 600 });
    expect(card).toHaveBeenCalledTimes(1);

    click(1000, link, { tap: true });
    click(1600, other, { tap: true });
    expect(card).toHaveBeenCalledTimes(2);
    other.remove();
    now.mockRestore();
  });

  it("leaves a modified click to the browser", () => {
    history("/home", "/help");
    const link = show("/account");
    const stop = (event: Event) => event.preventDefault();
    document.addEventListener("click", stop);
    fireEvent.click(link, { metaKey: true });
    fireEvent.click(link, { ctrlKey: true });
    document.removeEventListener("click", stop);
    expect(traverseTo).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});
