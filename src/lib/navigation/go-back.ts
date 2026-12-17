type HistoryEntry = { url: string | null; index: number; key: string };
type Navigation = {
  entries(): HistoryEntry[];
  currentEntry: HistoryEntry | null;
  traverseTo(key: string): {
    committed: Promise<unknown>;
    finished: Promise<unknown>;
  };
};

const AUTH_PAGES = [
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/welcome",
  "/splash",
];
const SIGNED_IN_PAGES = [
  "/home",
  "/account",
  "/scripts",
  "/scheduler",
  "/compliance",
];

const within = (pathname: string, sections: string[]) =>
  sections.some(
    (section) => pathname === section || pathname.startsWith(`${section}/`),
  );

const crossesSignIn = (here: string, there: string) =>
  (within(here, SIGNED_IN_PAGES) && within(there, AUTH_PAGES)) ||
  (within(here, AUTH_PAGES) && within(there, SIGNED_IN_PAGES));

const screen = (url: URL) => url.origin + url.pathname + url.search;

export function goBack(): boolean {
  const { navigation } = window as Window & { navigation?: Navigation };
  const current = navigation?.currentEntry;
  if (!navigation || !current?.url) return false;
  const here = new URL(current.url);
  const entries = navigation.entries();
  for (let i = current.index - 1; i >= 0; i--) {
    const entry = entries[i];
    if (!entry?.url) return false;
    const there = new URL(entry.url);
    if (screen(there) === screen(here)) continue;
    if (
      there.origin !== here.origin ||
      crossesSignIn(here.pathname, there.pathname)
    ) {
      return false;
    }
    const { committed, finished } = navigation.traverseTo(entry.key);
    committed.catch(() => {});
    finished.catch(() => {});
    return true;
  }
  return false;
}
