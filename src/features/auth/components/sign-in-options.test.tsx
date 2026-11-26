import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SignInOptions } from "./sign-in-options";

vi.mock("../hooks/use-social-sign-in", () => ({
  useSocialSignIn: () => ({
    googleButton: null,
    notice: null,
    start: vi.fn(),
    mockOpen: false,
    closeMock: vi.fn(),
    pickMockAccount: vi.fn(),
  }),
}));

describe("SignInOptions: signed out for being idle", () => {
  it("says so, and keeps ?next= on the ways in", () => {
    render(<SignInOptions next="/scripts?id=1" idleMinutes={15} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "You were signed out after 15 minutes of inactivity.",
    );
    expect(
      screen.getByRole("link", { name: "Sign in with email" }),
    ).toHaveAttribute("href", "/sign-in/email?next=%2Fscripts%3Fid%3D1");
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute(
      "href",
      "/sign-up?next=%2Fscripts%3Fid%3D1",
    );
  });

  it("says minute for a limit of one", () => {
    render(<SignInOptions next={null} idleMinutes={1} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "You were signed out after 1 minute of inactivity.",
    );
  });

  it("shows nothing otherwise", () => {
    render(<SignInOptions next={null} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
