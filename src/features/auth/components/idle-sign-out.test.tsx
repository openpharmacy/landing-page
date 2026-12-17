import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IdleSignOut, LAST_ACTIVITY_KEY } from "./idle-sign-out";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const replace = vi.fn();
const fetchMock = vi.fn();

const pings = () =>
  fetchMock.mock.calls.filter(([url]) => url === "/api/auth/activity");
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-11-25T10:00:00Z") });
  localStorage.clear();
  replace.mockReset();
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", {
    ...window.location,
    pathname: "/scripts/detail",
    search: "?id=0a5e21f9c5c32a0b",
    replace,
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const IDLE_URL =
  "/api/auth/expired?reason=idle&next=%2Fscripts%2Fdetail%3Fid%3D0a5e21f9c5c32a0b";

describe("IdleSignOut", () => {
  it("signs out after the limit and goes to sign in with the reason and the page", async () => {
    render(<IdleSignOut minutes={1} />);
    await wait(MINUTE - SECOND);
    expect(replace).not.toHaveBeenCalled();

    await wait(SECOND);
    expect(replace).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledWith(IDLE_URL);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clears the mock scripts' cookies as Log Out does", async () => {
    document.cookie = "op_asl_connected=1; path=/";
    expect(document.cookie).toContain("op_asl_connected");
    render(<IdleSignOut minutes={1} />);
    await wait(MINUTE);
    expect(replace).toHaveBeenCalledWith(IDLE_URL);
    expect(document.cookie).not.toContain("op_asl_connected");
  });

  it("counts the page load as activity for the other tabs", () => {
    render(<IdleSignOut minutes={15} />);
    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).toBe(String(Date.now()));
  });

  it("keeps the session while the user is active, pinging at most once a minute", async () => {
    render(<IdleSignOut minutes={15} />);
    await wait(30 * SECOND);
    fireEvent.pointerDown(document.body);
    expect(pings()).toHaveLength(0);
    await wait(30 * SECOND);
    expect(pings()).toHaveLength(1);
    expect(pings()[0][1]).toEqual({ method: "POST" });

    for (const fire of [
      () => fireEvent.keyDown(window, { key: "a" }),
      () => fireEvent.wheel(window),
      () => fireEvent.scroll(window),
      () => fireEvent.touchStart(window),
    ]) {
      await wait(20 * SECOND);
      fire();
    }
    expect(pings()).toHaveLength(2);
    await wait(MINUTE - SECOND);
    expect(pings()).toHaveLength(3);

    await wait(14 * MINUTE);
    expect(replace).not.toHaveBeenCalled();
    await wait(SECOND);
    expect(replace).toHaveBeenCalledWith(IDLE_URL);
    expect(pings()).toHaveLength(3);
  });

  it("with a limit under two minutes (tests), pings every half limit", async () => {
    const sent: number[] = [];
    const start = Date.now();
    fetchMock.mockImplementation(async () => {
      sent.push((Date.now() - start) / SECOND);
      return new Response(null, { status: 204 });
    });
    render(<IdleSignOut minutes={1} />);
    for (let i = 0; i < 4; i++) {
      await wait(20 * SECOND);
      fireEvent.pointerDown(document.body);
    }
    await wait(59 * SECOND);
    expect(sent).toEqual([30, 60, 90]);
    expect(replace).not.toHaveBeenCalled();
    await wait(SECOND);
    expect(replace).toHaveBeenCalledWith(IDLE_URL);
  });

  it("counts Back and Forward, which navigate without a click", async () => {
    render(<IdleSignOut minutes={15} />);
    await wait(2 * MINUTE);
    fireEvent.popState(window);
    await wait(0);
    expect(pings()).toHaveLength(1);
  });

  it("stays signed in while another tab is in use", async () => {
    render(<IdleSignOut minutes={1} />);
    await wait(50 * SECOND);
    const now = String(Date.now());
    localStorage.setItem(LAST_ACTIVITY_KEY, now);
    window.dispatchEvent(
      new StorageEvent("storage", { key: LAST_ACTIVITY_KEY, newValue: now }),
    );
    await wait(50 * SECOND);
    expect(replace).not.toHaveBeenCalled();
    expect(pings()).toHaveLength(0);

    await wait(10 * SECOND);
    expect(replace).toHaveBeenCalledWith(IDLE_URL);
  });

  it("after a sleep, counts the idle time before the return as activity", async () => {
    render(<IdleSignOut minutes={15} />);
    vi.setSystemTime(Date.now() + 20 * MINUTE);
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(replace).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledWith(IDLE_URL);
    expect(pings()).toHaveLength(0);
  });

  it("does not let the first touch after a sleep count as activity", async () => {
    render(<IdleSignOut minutes={15} />);
    vi.setSystemTime(Date.now() + 16 * MINUTE);
    await act(async () => {
      fireEvent.pointerDown(document.body);
    });
    expect(replace).toHaveBeenCalledWith(IDLE_URL);
    expect(pings()).toHaveLength(0);
  });

  it("checks on focus too", async () => {
    render(<IdleSignOut minutes={15} />);
    vi.setSystemTime(Date.now() + 16 * MINUTE);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(replace).toHaveBeenCalledWith(IDLE_URL);
  });

  it("counts a return within the limit as activity", async () => {
    render(<IdleSignOut minutes={15} />);
    await wait(2 * MINUTE);
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).toBe(String(Date.now()));
    await wait(0);
    expect(pings()).toHaveLength(1);
    expect(replace).not.toHaveBeenCalled();
  });

  it("goes to sign in, without the reason, when the site says the session has ended", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ signIn: true }, { status: 401 }),
    );
    render(<IdleSignOut minutes={15} />);
    await wait(2 * MINUTE);
    fireEvent.pointerDown(document.body);
    await wait(0);
    expect(replace).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledWith(
      "/api/auth/expired?next=%2Fscripts%2Fdetail%3Fid%3D0a5e21f9c5c32a0b",
    );
  });

  it("stops once signed out here, a ping still on its way included", async () => {
    let answer: (res: Response) => void = () => {};
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
    );
    const { unmount } = render(<IdleSignOut minutes={1} />);
    await wait(MINUTE - SECOND);
    fireEvent.pointerDown(document.body);
    await wait(SECOND);
    expect(pings()).toHaveLength(1);
    unmount();
    answer(Response.json({ signIn: true }, { status: 401 }));
    await wait(5 * MINUTE);
    expect(replace).not.toHaveBeenCalled();
  });
});
