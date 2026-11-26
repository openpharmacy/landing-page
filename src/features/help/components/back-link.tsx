import Link, { type LinkProps } from "next/link";

import { Icon } from "@/components/ui/icon";

export function BackLink({
  href,
  onNavigate,
}: {
  href: string;
  onNavigate?: LinkProps["onNavigate"];
}) {
  return (
    <Link
      href={href}
      onNavigate={onNavigate}
      className="inline-flex w-fit items-center gap-2 text-body-16 text-text-muted transition-colors hover:text-info-500"
    >
      <Icon src="/icons/help/arrow-left.svg" size={20} />
      Back
    </Link>
  );
}
