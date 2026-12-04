import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { scrollHomeToTop } from "./home";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "performance"] });
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  window.history.replaceState(null, "", "/sign-in/email");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("scrollHomeToTop", () => {
  it("scrolls to the top once Home is shown, and only once", () => {
    scrollHomeToTop();
    vi.advanceTimersByTime(500);
    expect(window.scrollTo).not.toHaveBeenCalled();

    window.history.pushState(null, "", "/home");
    vi.advanceTimersByTime(20);
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
    vi.advanceTimersByTime(1000);
    expect(window.scrollTo).toHaveBeenCalledOnce();
  });

  it("stops waiting when Home never shows", () => {
    scrollHomeToTop();
    vi.advanceTimersByTime(16_000);
    window.history.pushState(null, "", "/home");
    vi.advanceTimersByTime(1000);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
