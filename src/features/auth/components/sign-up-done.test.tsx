import { fireEvent, render, screen } from "@testing-library/react";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { describe, expect, it, vi } from "vitest";

import { SignUpDone } from "./sign-up-done";

const home = vi.hoisted(() => ({ scrollHomeToTop: vi.fn() }));
vi.mock("../model/home", () => home);

const router = {
  push: vi.fn(),
  replace: vi.fn(),
  prefetch: vi.fn(() => Promise.resolve()),
} as unknown as NextRouter;

describe("SignUpDone", () => {
  it("mentions the PIN only when the PIN step is shown", () => {
    const { rerender } = render(<SignUpDone withPin href="/home" />);
    expect(screen.getByText(/password and PIN have been/)).toBeInTheDocument();

    rerender(<SignUpDone withPin={false} href="/home" />);
    expect(
      screen.getByText(
        "Your account has been created successfully. You’re ready to go.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the green tick of the other All set! screens", () => {
    const { container } = render(<SignUpDone withPin={false} href="/home" />);
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "/icons/auth/tick-circle.svg",
    );
  });

  it("sends Log In to the given target", () => {
    render(<SignUpDone withPin={false} href="/home" />);
    expect(screen.getByRole("link", { name: "Log In" })).toHaveAttribute(
      "href",
      "/home",
    );
  });

  it("opens Home at the top", () => {
    render(
      <RouterContext.Provider value={router}>
        <SignUpDone withPin={false} href="/home" />
      </RouterContext.Provider>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Log In" }));
    expect(vi.mocked(router.push).mock.calls[0]?.[0]).toBe("/home");
    expect(home.scrollHomeToTop).toHaveBeenCalledOnce();
  });
});
