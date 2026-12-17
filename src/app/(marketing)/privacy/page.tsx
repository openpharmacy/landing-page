import type { Metadata } from "next";

import { LegalPage } from "@/features/legal/components/legal-page";
import { PRIVACY_POLICY } from "@/features/legal/data/privacy-policy";

export const metadata: Metadata = { title: "Privacy Policy · Open Pharmacy" };

export default function PrivacyPage() {
  return <LegalPage doc={PRIVACY_POLICY} />;
}
