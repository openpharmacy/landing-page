import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ChangePasswordFlow } from "@/features/account/components/change-password-flow";
import { getSession, thirdPartyMethod } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Change Password · Open Pharmacy" };

export default async function ChangePasswordPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in?next=/account/settings/password");
  if (thirdPartyMethod(session.profile)) redirect("/account/settings");
  return <ChangePasswordFlow />;
}
