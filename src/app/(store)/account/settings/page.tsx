import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SettingsMenu } from "@/features/account/components/settings-page";
import { getSession, thirdPartyMethod } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Account · Open Pharmacy" };

const CHANGE_PASSWORD = {
  href: "/account/settings/password",
  title: "Change Password",
  desc: "Choose a new password for your account.",
};

export default async function AccountSettingsPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in?next=/account/settings");
  return (
    <SettingsMenu
      backHref="/account"
      title="Account"
      rows={[
        ...(thirdPartyMethod(session.profile) ? [] : [CHANGE_PASSWORD]),
        {
          href: "/account/settings/management",
          title: "Account Management",
          desc: "Deactivate or delete your account.",
        },
      ]}
    />
  );
}
