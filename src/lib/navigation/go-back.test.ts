import { afterEach, describe, expect, it, vi } from "vitest";

import { goBack } from "./go-back";

const traverseTo = vi.fn((key: string) => ({
  committed: Promise.resolve(key),
  finished: Promise.resolve(key),
}));

function history(...urls: (string | null)[]) {
  const entries = urls.map((url, index) => ({
    url: url && new URL(url, "http://localhost").href,
    index,
    key: `key-${index}`,
  }));
  vi.stubGlobal("navigation", {
    entries: () => entries,
    currentEntry: entries.at(-1),
    traverseTo,
  });
}

function back() {
  traverseTo.mockClear();
  if (!goBack()) {
    expect(traverseTo).not.toHaveBeenCalled();
    return null;
  }
  expect(traverseTo).toHaveBeenCalledTimes(1);
  return traverseTo.mock.calls[0]?.[0];
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("goBack", () => {
  it("goes to the screen just before this one", () => {
    history("/home", "/scripts/detail?id=ab12");
    expect(back()).toBe("key-0");
    history("/account", "/help", "/help/orders-delivery");
    expect(back()).toBe("key-1");
    history("/help", "/help/orders-delivery/track", "/help#contact");
    expect(back()).toBe("key-1");
    history("/scripts?filter=active", "/scripts");
    expect(back()).toBe("key-0");
  });

  it("skips entries of the same screen", () => {
    history("/home", "/account", "/account");
    expect(back()).toBe("key-0");
    history("/scripts", "/help", "/help", "/help#contact");
    expect(back()).toBe("key-0");
    history("/help", "/help/account-security", "/help");
    expect(back()).toBe("key-1");
  });

  it("leaves it to the caller on the tab's first page", () => {
    history("/help/orders-delivery");
    expect(back()).toBeNull();
    history("/account", "/account");
    expect(back()).toBeNull();
  });

  it("leaves it to the caller without the Navigation API", () => {
    vi.stubGlobal("navigation", undefined);
    expect(goBack()).toBe(false);
  });

  it("does not leave the site", () => {
    history("https://example.com/", "/help");
    expect(back()).toBeNull();
    history("/help", null, "/help/orders-delivery");
    expect(back()).toBeNull();
  });

  it("does not step back across a sign-in", () => {
    for (const before of [
      "/sign-in",
      "/sign-in/email?next=%2Faccount",
      "/sign-up/verify",
      "/forgot-password",
      "/welcome",
      "/splash",
    ]) {
      for (const page of [
        "/home",
        "/account/privacy",
        "/scripts/detail?id=ab12",
        "/scheduler",
        "/compliance/vitals",
      ]) {
        history(before, page);
        expect(back(), `${before} <- ${page}`).toBeNull();
      }
    }
  });

  it("does not step back across a sign-out", () => {
    history("/account/settings", "/forgot-password");
    expect(back()).toBeNull();
    history("/account/settings/password", "/sign-in?next=%2Faccount");
    expect(back()).toBeNull();
    history("/home", "/sign-in?next=%2Fhome&reason=idle");
    expect(back()).toBeNull();
  });

  it("steps between sign-in pages and to or from the public ones", () => {
    history("/sign-in", "/sign-in/email");
    expect(back()).toBe("key-0");
    history("/sign-in/email", "/forgot-password");
    expect(back()).toBe("key-0");
    history("/", "/sign-up");
    expect(back()).toBe("key-0");
    history("/sign-up/google", "/terms");
    expect(back()).toBe("key-0");
    history("/sign-in", "/help");
    expect(back()).toBe("key-0");
    history("/signing", "/home");
    expect(back()).toBe("key-0");
  });

  it("lands once on a double click before the page changes", () => {
    history("/home", "/scripts", "/scripts/detail?id=ab12");
    expect(goBack()).toBe(true);
    expect(goBack()).toBe(true);
    expect(traverseTo.mock.calls).toEqual([["key-1"], ["key-1"]]);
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
    expect(goBack()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});
