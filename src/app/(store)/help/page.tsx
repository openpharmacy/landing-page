import type { Metadata } from "next";

import { HelpHome } from "@/features/help/components/help-home";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Help Center · Open Pharmacy" };

export default async function HelpCenterPage() {
  const session = await getSession();
  return <HelpHome backHref={session ? "/account" : "/"} />;
}
