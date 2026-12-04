import { afterEach, describe, expect, it, vi } from "vitest";

import { localStore } from "./browser-storage";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("localStore", () => {
  it("reads and writes this browser's localStorage", () => {
    localStore().setItem("k", "v");
    expect(localStorage.getItem("k")).toBe("v");
    expect(localStore().getItem("k")).toBe("v");
    localStore().removeItem("k");
    expect(localStorage.getItem("k")).toBeNull();
  });

  it("does not throw when the browser refuses a write, read or removal", () => {
    const refuse = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(refuse);
    const store = localStore();
    expect(() => store.setItem("k", "v")).not.toThrow();
    expect(store.getItem("k")).toBeNull();
    expect(() => store.removeItem("k")).not.toThrow();
  });
});
