import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  user: null as null | { firstName: string; lastName: string },
  session: null as null | {
    uid: string;
    profile?: {
      email?: string;
      name?: string;
      surname?: string;
      emailVerified?: boolean;
      method?: string;
    };
  },
}));
vi.mock("@/lib/auth/get-session", () => ({
  getServerSession: async () => h.user,
}));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  getSession: async () => h.session,
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

import AccountLoading from "./(hub)/loading";
import NotificationsPage from "./notifications/page";
import PrivacySecurityPage from "./privacy/page";
import AccountManagementPage from "./settings/management/page";
import AccountSettingsPage from "./settings/page";
import ChangePasswordPage from "./settings/password/page";

type Menu = ReactElement<{
  title: string;
  backHref: string;
  rows: { href: string; title: string; desc?: string }[];
}>;

beforeEach(() => {
  h.user = null;
  h.session = null;
});

describe("/account/privacy", () => {
  it("sends a guest to sign in and back", async () => {
    await expect(PrivacySecurityPage()).rejects.toThrow(
      "REDIRECT /sign-in?next=/account/privacy",
    );
  });

  it("links only the two privacy pages", async () => {
    h.user = { firstName: "Ann", lastName: "Lee" };
    const page = (await PrivacySecurityPage()) as Menu;
    expect(page.props.title).toBe("Privacy & Security");
    expect(page.props.backHref).toBe("/account");
    expect(page.props.rows.map((row) => [row.title, row.href])).toEqual([
      [
        "How we protect your prescriptions",
        "/help/prescriptions-scripts/prescription-privacy-and-security",
      ],
      ["Privacy Policy", "/privacy"],
    ]);
  });
});

const signedInWith = (method?: string) => {
  h.session = {
    uid: "u-1",
    profile: { email: "a@b.com", name: "Ann", surname: "Lee", method },
  };
};

describe("/account/settings", () => {
  const titles = async () =>
    ((await AccountSettingsPage()) as Menu).props.rows.map((row) => row.title);

  it("describes each row, as Privacy & Security does", async () => {
    signedInWith("email");
    const page = (await AccountSettingsPage()) as Menu;
    expect(page.props.rows.map((row) => [row.title, row.desc])).toEqual([
      ["Change Password", "Choose a new password for your account."],
      ["Account Management", "Deactivate or delete your account."],
    ]);
  });

  it("has no Change Password after a Google or Apple sign-in", async () => {
    for (const method of ["google", "apple"]) {
      signedInWith(method);
      expect(await titles()).toEqual(["Account Management"]);
    }
  });

  it("keeps Change Password for a session from before the sign-in method", async () => {
    signedInWith(undefined);
    expect(await titles()).toEqual(["Change Password", "Account Management"]);
  });

  it("sends a guest to sign in and back", async () => {
    await expect(AccountSettingsPage()).rejects.toThrow(
      "REDIRECT /sign-in?next=/account/settings",
    );
  });
});

describe("/account/settings/password", () => {
  it("goes back to the Account page after a Google or Apple sign-in", async () => {
    for (const method of ["google", "apple"]) {
      signedInWith(method);
      await expect(ChangePasswordPage()).rejects.toThrow(
        "REDIRECT /account/settings",
      );
    }
  });

  it("opens for an email sign-in and an older session", async () => {
    for (const method of ["email", undefined]) {
      signedInWith(method);
      await expect(ChangePasswordPage()).resolves.toBeTruthy();
    }
  });

  it("sends a guest to sign in and back", async () => {
    await expect(ChangePasswordPage()).rejects.toThrow(
      "REDIRECT /sign-in?next=/account/settings/password",
    );
  });
});

describe("/account/settings/management", () => {
  it("says a deactivated account is reactivated by email", async () => {
    h.user = { firstName: "Ann", lastName: "Lee" };
    const page = (await AccountManagementPage()) as Menu;
    expect(page.props.rows[0]).toMatchObject({
      title: "Deactivate Account",
      desc: "Temporarily disable your account. Email us to reactivate.",
    });
  });
});

describe("/account/notifications", () => {
  it("keys the choices by the signed-in user", async () => {
    h.session = { uid: "u-1" };
    const one = (await NotificationsPage()) as ReactElement<{
      storageKey: string;
    }>;
    h.session = { uid: "u-2" };
    const two = (await NotificationsPage()) as ReactElement<{
      storageKey: string;
    }>;
    expect(one.props.storageKey).toMatch(/^op_notifications:[0-9a-f]{16}$/);
    expect(one.props.storageKey).not.toBe(two.props.storageKey);
  });
});

describe("/account while it loads", () => {
  const banner = async () =>
    ((await AccountLoading()) as ReactElement<{ banner: boolean }>).props
      .banner;

  it("keeps room for the verify banner while the email is unverified", async () => {
    h.session = { uid: "u-1", profile: { emailVerified: false } };
    expect(await banner()).toBe(true);
    h.session = { uid: "u-1", profile: { emailVerified: true } };
    expect(await banner()).toBe(false);
  });
});
