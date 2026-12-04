import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EXPIRY_DISCLAIMER, ExpiryInfo } from "./expiry-info";

const icon = () =>
  screen.getByRole("button", { name: "About this expiry date" });
const tip = () => screen.queryByRole("tooltip");

function setup() {
  const onCardClick = vi.fn();
  render(
    <div>
      <div onClick={onCardClick}>
        <span>Expires Apr 2, 2027</span>
        <ExpiryInfo />
      </div>
      <button type="button">Elsewhere</button>
    </div>,
  );
  return { onCardClick };
}

afterEach(() => vi.useRealTimers());

describe("ExpiryInfo", () => {
  it("says why the date is an estimate, word for word", () => {
    expect(EXPIRY_DISCLAIMER.join("\n\n")).toBe(
      "Expiry date estimated by OpenPharmacy.\n\n" +
        "Actual validity may differ because Australian states and territories have different dispensing rules, and the information we receive may be incomplete.\n\n" +
        "Please confirm with your healthcare provider or pharmacist if you are unsure.",
    );
  });

  it("opens on a click or tap and closes on the next, without opening the card", () => {
    const { onCardClick } = setup();
    expect(tip()).toBeNull();
    expect(icon()).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(icon());
    const panel = tip() as HTMLElement;
    expect([...panel.querySelectorAll("p")].map((p) => p.textContent)).toEqual(
      EXPIRY_DISCLAIMER,
    );
    expect(icon()).toHaveAttribute("aria-expanded", "true");
    expect(icon()).toHaveAttribute("aria-describedby", panel.id);
    expect(panel.parentElement).toBe(document.body);
    expect(panel).toHaveClass("fixed", "motion-safe:animate-tip-in");

    fireEvent.click(panel);
    expect(onCardClick).not.toHaveBeenCalled();
    expect(tip()).not.toBeNull();

    fireEvent.click(icon());
    expect(tip()).toBeNull();
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it("closes on Escape and on a press outside, not on a press inside", () => {
    setup();
    fireEvent.click(icon());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(tip()).toBeNull();

    fireEvent.click(icon());
    fireEvent.pointerDown(tip() as HTMLElement);
    expect(tip()).not.toBeNull();
    fireEvent.pointerDown(screen.getByText("Expires Apr 2, 2027"));
    expect(tip()).toBeNull();
  });

  it("shows on mouse hover, after a moment, and stays while the pointer is on it", () => {
    vi.useFakeTimers();
    setup();
    fireEvent.pointerEnter(icon(), { pointerType: "mouse" });
    expect(tip()).toBeNull();
    act(() => vi.advanceTimersByTime(100));
    expect(tip()).not.toBeNull();

    fireEvent.pointerLeave(icon(), { pointerType: "mouse" });
    fireEvent.pointerEnter(tip() as HTMLElement, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(500));
    expect(tip()).not.toBeNull();

    fireEvent.pointerLeave(tip() as HTMLElement, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(150));
    expect(tip()).toBeNull();
  });

  it("does not open for a pointer that only passes over it, or for touch", () => {
    vi.useFakeTimers();
    setup();
    fireEvent.pointerEnter(icon(), { pointerType: "mouse" });
    fireEvent.pointerLeave(icon(), { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(500));
    expect(tip()).toBeNull();

    fireEvent.pointerEnter(icon(), { pointerType: "touch" });
    act(() => vi.advanceTimersByTime(500));
    expect(tip()).toBeNull();
  });

  it("stays open after a click once the mouse leaves", () => {
    vi.useFakeTimers();
    setup();
    fireEvent.pointerEnter(icon(), { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(100));
    fireEvent.click(icon());
    fireEvent.pointerLeave(icon(), { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(500));
    expect(tip()).not.toBeNull();
  });

  it("opens on keyboard focus and closes when focus moves on", () => {
    setup();
    fireEvent.focus(icon());
    expect(tip()).not.toBeNull();
    fireEvent.blur(icon(), {
      relatedTarget: screen.getByRole("button", { name: "Elsewhere" }),
    });
    expect(tip()).toBeNull();

    fireEvent.pointerDown(icon());
    fireEvent.focus(icon());
    expect(tip()).toBeNull();
    fireEvent.click(icon());
    fireEvent.click(icon());
    fireEvent.blur(icon(), {
      relatedTarget: screen.getByRole("button", { name: "Elsewhere" }),
    });

    fireEvent.focus(icon());
    fireEvent.pointerDown(icon());
    fireEvent.click(icon());
    fireEvent.click(icon());
    fireEvent.blur(icon(), {
      relatedTarget: screen.getByRole("button", { name: "Elsewhere" }),
    });
    fireEvent.focus(icon());
    expect(tip()).not.toBeNull();
  });
});
