import Link from "next/link";

import { Label } from "@/components/ui/label";

export function TermsLabel({ htmlFor }: { htmlFor: string }) {
  return (
    <Label htmlFor={htmlFor} className="text-legal-14 text-secondary-900">
      I agree with{" "}
      <Link
        href="/terms"
        target="_blank"
        rel="noopener noreferrer"
        className="font-bold text-info-500 hover:underline"
      >
        Terms of Use
      </Link>{" "}
      and{" "}
      <Link
        href="/privacy"
        target="_blank"
        rel="noopener noreferrer"
        className="font-bold text-info-500 hover:underline"
      >
        Privacy Policy
      </Link>
    </Label>
  );
}
