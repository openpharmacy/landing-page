import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";
import { HiddenScreensProvider } from "@/providers/hidden-screens";

import { ResetPasswordFlow } from "./reset-password-flow";

const api = vi.hoisted(() => ({
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}));
vi.mock("../api/auth-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/auth-api")>()),
  ...api,
}));

const CODE_ERROR = "Verification Code is invalid or it has expired";

const apiError = (status: number, message: string, field?: string) =>
  new ApiError({
    status,
    message,
    code: `http_${status}`,
    detail: field ? { error: message, field } : { error: message },
  });

const router = {
  push: vi.fn(),
  replace: vi.fn(),
  prefetch: vi.fn(() => Promise.resolve()),
} as unknown as NextRouter;

function start(showHidden = false) {
  render(
    <RouterContext.Provider value={router}>
      <HiddenScreensProvider value={showHidden}>
        <ResetPasswordFlow />
      </HiddenScreensProvider>
    </RouterContext.Provider>,
  );
}

async function toCode(email = "ann@b.com") {
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: email },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send Reset Email" }));
  await screen.findByLabelText("Digit 1");
}

function typeCode(code: string) {
  for (const [i, digit] of [...code].entries()) {
    fireEvent.change(screen.getByLabelText(`Digit ${i + 1}`), {
      target: { value: digit },
    });
  }
}

async function toPassword(code = "4821") {
  await toCode();
  typeCode(code);
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  await waitFor(() => expect(newPassword()).toBeInTheDocument());
}

const newPassword = () => document.querySelector("#new-password");

function setPassword(value: string) {
  fireEvent.change(newPassword()!, { target: { value } });
  fireEvent.change(document.querySelector("#confirm-password")!, {
    target: { value },
  });
  fireEvent.click(screen.getByRole("button", { name: "Reset Password" }));
}

describe("ResetPasswordFlow", () => {
  beforeEach(() => {
    api.requestPasswordReset.mockReset().mockResolvedValue(undefined);
    api.resetPassword.mockReset().mockResolvedValue(undefined);
    vi.mocked(router.push).mockClear();
    vi.mocked(router.replace).mockClear();
  });

  it("sends the reset email and moves to the code step", async () => {
    start();
    await toCode(" ann@b.com ");
    expect(api.requestPasswordReset).toHaveBeenCalledWith("ann@b.com");
  });

  it("stays on the email step when the request fails", async () => {
    api.requestPasswordReset.mockRejectedValue(
      apiError(
        502,
        "The service is not available right now. Please try again.",
      ),
    );
    start();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "ann@b.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Reset Email" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The service is not available right now.",
    );
    expect(screen.queryByLabelText("Digit 1")).not.toBeInTheDocument();
  });

  it("resends the code after 30 seconds, on the phone too", async () => {
    vi.useFakeTimers();
    try {
      start();
      fireEvent.change(screen.getByLabelText("Email"), {
        target: { value: "ann@b.com" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Send Reset Email" }));
      await act(async () => {});
      expect(
        screen.getByRole("button", { name: "Resend in 30s" }),
      ).toBeDisabled();
      for (let i = 0; i < 30; i += 1) {
        act(() => {
          vi.advanceTimersByTime(1000);
        });
      }
      fireEvent.click(screen.getByRole("button", { name: "Resend" }));
      await act(async () => {});
    } finally {
      vi.useRealTimers();
    }
    expect(api.requestPasswordReset).toHaveBeenCalledTimes(2);
  });

  it("has one Back on every size: the previous screen, then one step back", async () => {
    const traverseTo = vi.fn(() => ({
      committed: Promise.resolve(),
      finished: Promise.resolve(),
    }));
    const entries = ["/sign-in/email", "/forgot-password"].map(
      (path, index) => ({
        url: `http://localhost${path}`,
        index,
        key: `key-${index}`,
      }),
    );
    vi.stubGlobal("navigation", {
      entries: () => entries,
      currentEntry: entries[1],
      traverseTo,
    });
    try {
      start();
      expect(screen.queryByRole("link", { name: "Back to home" })).toBeNull();
      const back = screen.getByRole("link", { name: "Back" });
      expect(back).toHaveAttribute("href", "/sign-in/email");
      expect(back).not.toHaveClass("hidden");
      fireEvent.click(back);
      expect(traverseTo).toHaveBeenCalledWith("key-0");
      expect(router.push).not.toHaveBeenCalled();

      await toCode();
      expect(screen.queryByRole("link", { name: /Back/ })).toBeNull();
      const step = screen.getByRole("button", { name: "Back" });
      expect(step).not.toHaveClass("hidden");
      fireEvent.click(step);
      expect(
        await screen.findByRole("button", { name: "Send Reset Email" }),
      ).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("goes to the email sign-in rather than back into the account", () => {
    const traverseTo = vi.fn();
    const entries = ["/account/settings", "/forgot-password"].map(
      (path, index) => ({
        url: `http://localhost${path}`,
        index,
        key: `key-${index}`,
      }),
    );
    vi.stubGlobal("navigation", {
      entries: () => entries,
      currentEntry: entries[1],
      traverseTo,
    });
    try {
      start();
      fireEvent.click(screen.getByRole("link", { name: "Back" }));
      expect(traverseTo).not.toHaveBeenCalled();
      expect(vi.mocked(router.replace).mock.calls[0]?.[0]).toBe(
        "/sign-in/email",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("resets with the email, code and new password, then shows done", async () => {
    start();
    await toPassword("4821");
    setPassword("newpass7");
    expect(await screen.findByText("All set!")).toBeInTheDocument();
    expect(api.resetPassword).toHaveBeenCalledWith({
      email: "ann@b.com",
      code: "4821",
      password: "newpass7",
      passwordConfirmation: "newpass7",
    });
  });

  it("logs in with email from All set!, in place of the reset form", async () => {
    start();
    await toPassword();
    setPassword("newpass7");
    const logIn = await screen.findByRole("link", { name: "Log in" });
    expect(logIn).toHaveAttribute("href", "/sign-in/email");
    fireEvent.click(logIn);
    expect(vi.mocked(router.replace).mock.calls[0]?.[0]).toBe("/sign-in/email");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("goes on to the PIN step when the hidden screens are shown", async () => {
    start(true);
    await toPassword();
    setPassword("newpass7");
    expect(
      await screen.findByRole("heading", { name: "Set a PIN" }),
    ).toBeInTheDocument();
  });

  it("returns to the code step with the message for a wrong code", async () => {
    api.resetPassword.mockRejectedValueOnce(apiError(400, CODE_ERROR, "code"));
    start();
    await toPassword("0000");
    setPassword("newpass7");
    expect(await screen.findByRole("alert")).toHaveTextContent(CODE_ERROR);
    expect(screen.getByLabelText("Digit 1")).toBeInTheDocument();

    typeCode("4821");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(newPassword()).toHaveValue("newpass7"));
    fireEvent.click(screen.getByRole("button", { name: "Reset Password" }));
    expect(await screen.findByText("All set!")).toBeInTheDocument();
    expect(api.resetPassword).toHaveBeenLastCalledWith(
      expect.objectContaining({ code: "4821", password: "newpass7" }),
    );
  });

  it("shows password errors under the password field", async () => {
    api.resetPassword.mockRejectedValue(
      apiError(400, "New password can not be one of your last 4 passwords"),
    );
    start();
    await toPassword();
    setPassword("newpass7");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "New password can not be one of your last 4 passwords",
    );
    expect(newPassword()).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reset Password" }),
    ).toBeEnabled();
  });
});
