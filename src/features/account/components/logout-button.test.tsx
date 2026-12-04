import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LogoutButton } from "./logout-button";

const push = vi.fn();
const refresh = vi.fn();
const signOut = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/features/auth/hooks/use-auth-actions", () => ({
  useAuthActions: () => ({ signOut }),
}));

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
  signOut.mockReset();
});

const row = () => screen.getByRole("button", { name: /Log Out/ });
const dialog = () =>
  screen.getByRole("dialog", { name: "Are you sure you want to log out?" });
const confirm = () => screen.getByRole("button", { name: "Log Out" });

async function logOut(user: ReturnType<typeof userEvent.setup>) {
  render(<LogoutButton />);
  await user.click(row());
  await user.click(confirm());
}

describe("LogoutButton", () => {
  it("asks first and signs nothing out until confirmed", async () => {
    const user = userEvent.setup();
    render(<LogoutButton />);
    await user.click(row());

    expect(dialog()).toBeVisible();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("asks even when the row is tapped twice", async () => {
    const user = userEvent.setup();
    render(<LogoutButton />);
    await user.click(row());
    fireEvent.click(confirm(), { detail: 2 });

    expect(dialog()).toBeVisible();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("closes on Cancel and stays signed in", async () => {
    const user = userEvent.setup();
    render(<LogoutButton />);
    await user.click(row());
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("is busy until the site answers, then goes to the landing page", async () => {
    let answer: (result: string) => void = () => {};
    signOut.mockReturnValue(
      new Promise<string>((resolve) => {
        answer = resolve;
      }),
    );
    const user = userEvent.setup();
    await logOut(user);
    expect(dialog()).toHaveAttribute("aria-busy", "true");
    expect(confirm()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(dialog()).toBeVisible();

    answer("done");
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says so in the dialog, and stays, when the site cannot be reached", async () => {
    signOut.mockResolvedValue("unreachable");
    const user = userEvent.setup();
    await logOut(user);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Could not reach OpenPharmacy, so you are still signed in.",
    );
    expect(dialog()).toContainElement(alert);
    expect(confirm()).toBeEnabled();
    expect(push).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(row());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears the session through the expired route when sign-out fails", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    signOut.mockResolvedValue("failed");
    const user = userEvent.setup();
    await logOut(user);

    await vi.waitFor(() =>
      expect(assign).toHaveBeenCalledWith("/api/auth/expired?next=/"),
    );
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
