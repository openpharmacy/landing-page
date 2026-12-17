import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DayStrip, WeekHeader } from "./date-strips";

const ROW = 296;

let replace: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get: () => ROW,
  });
  replace = vi.spyOn(window.history, "replaceState");
});
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(HTMLElement.prototype, "offsetWidth");
  replace.mockRestore();
});

const row = () =>
  screen.getByRole("link", { current: "date" }).closest(".touch-pan-y")!;

function drag(el: Element, dx: number, dy = 0, settle = true) {
  fireEvent.pointerDown(el, {
    clientX: 200,
    clientY: 100,
    pointerId: 1,
    isPrimary: true,
  });
  for (let i = 1; i <= 5; i++) {
    fireEvent.pointerMove(el, {
      clientX: 200 + (dx * i) / 5,
      clientY: 100 + (dy * i) / 5,
      pointerId: 1,
    });
  }
  fireEvent.pointerUp(el, {
    clientX: 200 + dx,
    clientY: 100 + dy,
    pointerId: 1,
  });
  if (settle) act(() => vi.advanceTimersByTime(200));
}

describe("dragging the week's days", () => {
  it("moves the week by the days dragged, without a navigation", () => {
    render(<WeekHeader date="2025-10-12" />);
    drag(row(), -50);
    expect(replace).toHaveBeenLastCalledWith(
      null,
      "",
      "/scheduler?view=week&date=2025-10-13",
    );
    drag(row(), 95);
    expect(replace).toHaveBeenLastCalledWith(
      null,
      "",
      "/scheduler?view=week&date=2025-10-11",
    );
  });

  it("keeps both moves of two quick drags", () => {
    render(<DayStrip date="2025-10-12" />);
    const strip = () => screen.getByText("12").closest(".touch-pan-y")!;
    const quick = (el: Element) => {
      fireEvent.pointerDown(el, {
        clientX: 300,
        clientY: 10,
        pointerId: 1,
        isPrimary: true,
      });
      fireEvent.pointerMove(el, { clientX: 250, clientY: 10, pointerId: 1 });
      fireEvent.pointerUp(el, { clientX: 200, clientY: 10, pointerId: 1 });
    };
    const el = strip();
    quick(el);
    act(() => vi.advanceTimersByTime(50));
    quick(el);
    act(() => vi.advanceTimersByTime(300));
    expect(replace).toHaveBeenLastCalledWith(
      null,
      "",
      "/scheduler?view=day&date=2025-10-14",
    );
  });

  it("sits still when the date comes back from outside", () => {
    const { rerender, container } = render(<DayStrip date="2025-10-12" />);
    drag(screen.getByText("12").closest(".touch-pan-y")!, -100);
    rerender(<DayStrip date="2025-10-13" />);
    rerender(<DayStrip date="2025-10-12" />);
    const moving = container.querySelector(".touch-pan-y > div") as HTMLElement;
    expect(moving.style.transform).toBe("");
  });

  it("follows one finger; a second one is left to the browser", () => {
    render(<DayStrip date="2025-10-12" />);
    const el = screen.getByText("12").closest(".touch-pan-y")!;
    fireEvent.pointerDown(el, {
      clientX: 300,
      clientY: 10,
      pointerId: 1,
      isPrimary: true,
    });
    fireEvent.pointerMove(el, { clientX: 230, clientY: 10, pointerId: 1 });
    fireEvent.pointerDown(el, {
      clientX: 100,
      clientY: 10,
      pointerId: 2,
      isPrimary: false,
    });
    fireEvent.pointerUp(el, { clientX: 100, clientY: 10, pointerId: 2 });
    fireEvent.pointerMove(el, { clientX: 190, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(el, { clientX: 190, clientY: 10, pointerId: 1 });
    act(() => vi.advanceTimersByTime(300));
    expect(replace).toHaveBeenLastCalledWith(
      null,
      "",
      "/scheduler?view=day&date=2025-10-13",
    );
  });

  it("stays on the week when the drag is short of half a day", () => {
    render(<WeekHeader date="2025-10-12" />);
    drag(row(), -15);
    expect(replace).not.toHaveBeenCalled();
  });

  it("leaves a vertical move to the page", () => {
    render(<WeekHeader date="2025-10-12" />);
    drag(row(), -10, 60);
    expect(replace).not.toHaveBeenCalled();
  });

  it("does not open the day a drag started on, but a tap still does", () => {
    render(<WeekHeader date="2025-10-12" />);
    const day = screen.getByRole("link", { name: /13/ });
    drag(day, -50, 0, false);
    expect(fireEvent.click(day)).toBe(false);
    act(() => vi.advanceTimersByTime(200));
    fireEvent.pointerDown(day, {
      clientX: 10,
      clientY: 10,
      pointerId: 2,
      isPrimary: true,
    });
    fireEvent.pointerUp(day, { clientX: 12, clientY: 10, pointerId: 2 });
    expect(fireEvent.click(day)).toBe(true);
  });

  it("lets a later click through after a finger drag (no click follows it)", () => {
    render(<WeekHeader date="2025-10-12" />);
    drag(row(), -50);
    const day = screen.getByRole("link", { name: /15/ });
    expect(fireEvent.click(day)).toBe(true);
  });

  it("shows only the week's seven days to assistive tech", () => {
    render(<WeekHeader date="2025-10-12" />);
    expect(screen.getAllByRole("link")).toHaveLength(7);
  });
});

describe("scrolling the days", () => {
  const strip = () => screen.getByText("12").closest(".touch-pan-y")!;
  const wheel = (init: { deltaX?: number; deltaY?: number }, times = 1) => {
    for (let i = 0; i < times; i++) fireEvent.wheel(strip(), init);
    act(() => vi.advanceTimersByTime(400));
  };
  const last = () => replace.mock.lastCall?.[2];

  it("moves a day for each short wheel scroll, down or right is later", () => {
    render(<DayStrip date="2025-10-12" />);
    wheel({ deltaY: 10 });
    expect(last()).toBe("/scheduler?view=day&date=2025-10-13");
    wheel({ deltaY: -4 });
    expect(last()).toBe("/scheduler?view=day&date=2025-10-12");
    wheel({ deltaX: 30, deltaY: 2 });
    expect(last()).toBe("/scheduler?view=day&date=2025-10-13");
  });

  it("moves more days for a longer scroll, at most a row's worth", () => {
    render(<DayStrip date="2025-10-12" />);
    wheel({ deltaY: 40 }, 6);
    expect(last()).toBe("/scheduler?view=day&date=2025-10-14");
    wheel({ deltaY: 100 }, 10);
    expect(last()).toBe("/scheduler?view=day&date=2025-10-17");
  });

  it("does not scroll the page while the pointer is over the row", () => {
    render(<DayStrip date="2025-10-12" />);
    expect(fireEvent.wheel(strip(), { deltaY: 100 })).toBe(false);
  });
});
