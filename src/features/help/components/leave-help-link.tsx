"use client";

import { BackLink } from "./back-link";

type HistoryEntry = { url: string | null; index: number; key: string };
type Navigation = {
  entries(): HistoryEntry[];
  currentEntry: HistoryEntry | null;
  traverseTo(key: string): {
    committed: Promise<unknown>;
    finished: Promise<unknown>;
  };
};

const isHelpPage = (url: string) => {
  const { pathname } = new URL(url);
  return pathname === "/help" || pathname.startsWith("/help/");
};

export function leaveHelp(): boolean {
  const { navigation } = window as Window & { navigation?: Navigation };
  const current = navigation?.currentEntry;
  if (!navigation || !current) return false;
  const entries = navigation.entries();
  for (let i = current.index - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry?.url && !isHelpPage(entry.url)) {
      const { committed, finished } = navigation.traverseTo(entry.key);
      committed.catch(() => {});
      finished.catch(() => {});
      return true;
    }
  }
  return false;
}

export function LeaveHelpLink({ href }: { href: string }) {
  return (
    <BackLink
      href={href}
      onNavigate={(event) => {
        if (leaveHelp()) event.preventDefault();
      }}
    />
  );
}
