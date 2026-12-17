import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { NotificationSettings } from "./notification-settings";

const KEY = "op_notifications:0123456789abcdef";

const toggle = (name: string) => screen.getByRole("switch", { name });

beforeEach(() => window.localStorage.clear());

describe("NotificationSettings", () => {
  it("turns a choice on and off", async () => {
    const user = userEvent.setup();
    render(<NotificationSettings storageKey={KEY} />);
    expect(toggle("Health Tips SMS")).toHaveAttribute("aria-checked", "false");

    await user.click(toggle("Health Tips SMS"));
    expect(toggle("Health Tips SMS")).toHaveAttribute("aria-checked", "true");
  });

  it("lists the user's topics, not Order Updates", () => {
    render(<NotificationSettings storageKey={KEY} />);
    const titles = screen
      .getAllByRole("switch")
      .filter((s) => s.getAttribute("aria-label")?.endsWith(" Email"))
      .map((s) => s.getAttribute("aria-label")?.replace(/ Email$/, ""));
    expect(titles).toEqual([
      "Prescription Reminders",
      "Promotions & Offers",
      "Health Tips",
      "Account Security",
    ]);
    expect(screen.queryByText("Order Updates")).toBeNull();
  });

  it("keeps the choices for the next visit, per user", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<NotificationSettings storageKey={KEY} />);
    await user.click(toggle("Promotions & Offers Push"));
    unmount();

    render(<NotificationSettings storageKey={KEY} />);
    expect(toggle("Promotions & Offers Push")).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(JSON.parse(window.localStorage.getItem(KEY) ?? "{}")).toMatchObject({
      promotions: { email: true, push: false, sms: false },
    });
  });

  it("starts from the defaults for another user", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<NotificationSettings storageKey={KEY} />);
    await user.click(toggle("Health Tips Email"));
    unmount();

    render(<NotificationSettings storageKey="op_notifications:other" />);
    expect(toggle("Health Tips Email")).toHaveAttribute("aria-checked", "true");
  });

  it("shows the other choices saved before Order Updates was removed", () => {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({
        orders: { email: false, push: false, sms: true },
        tips: { email: true, push: true, sms: true },
      }),
    );
    render(<NotificationSettings storageKey={KEY} />);
    expect(toggle("Health Tips SMS")).toHaveAttribute("aria-checked", "true");
    expect(screen.getAllByRole("switch")).toHaveLength(12);
  });
});
