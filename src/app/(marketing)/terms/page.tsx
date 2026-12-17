import type { Metadata } from "next";

import { LegalPage } from "@/features/legal/components/legal-page";
import { TERMS_OF_USE } from "@/features/legal/data/terms-of-use";

export const metadata: Metadata = { title: "Terms of Use · Open Pharmacy" };

export default function TermsPage() {
  return <LegalPage doc={TERMS_OF_USE} />;
}
