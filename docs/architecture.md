# Architecture

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript (strict) ·
Tailwind v4 · react-hook-form + zod · Zustand · Vitest + Testing Library.

## Request flow

```
browser ──► /api/* route (src/app/api) ──► opRequest (src/lib/api/op/client.ts) ──► Open Pharmacy API
   ▲                    │
   └── JSON, cookies ◄──┘
```

Pages are Server Components that read the API on the server through the same
modules. Client components call the site's routes with `fetch`
(`features/<area>/api/*-api.ts`). The browser never calls the API, never sees
the app token, and has no access to the user's tokens (all cookies are
httpOnly).

`opRequest` adds the headers the API expects:

- `X-App-Token`: the app token from `POST /token`. It is cached per server
  instance, shared by concurrent requests, renewed 5 minutes before it
  expires, and requested again once if the API refuses it.
- `x-conformance-id`, `x-device-id`.
- `Authorization: Bearer <ID token>` and `x-client-id: <uid>` for user calls.

Each call has a 30 s timeout. An API error becomes an `ApiError` with the
API's own message. `respond.ts` turns it into the route's answer: 4xx keeps
the API's text, anything else is a 502 with a generic message.
`isSessionGone` decides when only signing in again helps (expired, invalid
or revoked ID token, unknown device). The route then clears the cookies and
the page sends the user to sign in.

## Session

| Cookie                | Holds                                                    | Lifetime                                      |
| --------------------- | -------------------------------------------------------- | --------------------------------------------- |
| `op_session`          | ID token                                                 | 30 days, or the browser session (Remember me) |
| `op_refresh`          | refresh token                                            | same                                          |
| `op_uid`              | user id                                                  | same                                          |
| `op_user`             | name, email, email verified, sign-in method              | same                                          |
| `op_remember`         | `1`, or `0` when Remember me was unticked                | same                                          |
| `op_active`           | when the user was last active (ms)                       | same                                          |
| `op_last_user`        | name and email, for the quick login                      | 400 days, or the browser session              |
| `op_remembered_email` | the email "Remember me" keeps for the next email sign-in | 400 days                                      |
| `op_device`           | device id, created on the first visit                    | 400 days                                      |
| `op_mysl`             | MySL access token as `uid:expiresAt:token`               | the token's own                               |
| `op_sync`             | when the last background sync started                    | 10 minutes                                    |
| `op_archived`         | the user's archived scripts as `uid:id.id`               | 400 days                                      |

All are httpOnly, `SameSite=Lax`, and `Secure` in production. Sign-out
clears all but `op_device`, `op_last_user` and `op_remembered_email`; deleting
or deactivating the account also clears those two. An email sign-in with
"Remember me" ticked (and every one on the phone layout) writes
`op_remembered_email`, and the email sign-in form starts with that email and
the box ticked; unticked, it is deleted. Sign-up, Google/Apple and a sign-in on
the phone layout (it has no Remember me box) keep 30 days.

After a Google or Apple sign-in (the method in `op_user`), Account has no
Change Password and Edit Profile keeps the email as it is: both need a
password, which that sign-in never asked for.

Every sign-in, and the "Log In" at the end of sign-up, opens Home. The
`?next=` that the proxy and the pages add on the way to sign-in is not
followed afterwards.

`src/proxy.ts` runs before every page and route. It:

- refuses POST/PUT/DELETE to `/api/*` from other sites (`Sec-Fetch-Site`, `Origin`);
- creates `op_device`;
- ends a session left idle for `OP_IDLE_TIMEOUT_MINUTES` (default 15):
  it clears the cookies and sends a page to
  `/sign-in?next=<page>&reason=idle`;
- renews the ID token with `/identity/v1/refresh-token` when less than 2
  minutes are left, so the same request already uses the new token, with the
  lifetime chosen at sign-in. If the API refuses the refresh, it clears the
  session;
- sends guests away from `/account/*`.

## Idle sign-out

Every session ends after `OP_IDLE_TIMEOUT_MINUTES` (default 15) without
activity, "Remember me" included: Remember me only lets the cookies outlive
the browser and keeps the email for the next sign-in (`op_remembered_email`)
and the quick login's `op_last_user`.

- `op_active` holds the time of the last activity. Sign-in, sign-up,
  Google/Apple and a password or email change write it. The proxy renews it
  for a page loaded in the browser and for a POST/PUT/DELETE to `/api/*`
  other than the background sync. Background calls (`/api/app/version`,
  `/api/auth/me`, `/api/auth/email-status`, `/api/scripts/sync`) and
  prefetches do not count. A session from before the cookie starts counting
  at its next request.
- Next hides its router headers (`rsc`, `next-router-prefetch`) from the
  proxy, so there an in-app navigation cannot be told from a prefetch. The
  page counts it instead: `IdleSignOut` (`features/auth`, mounted by the root
  layout for a signed-in user) listens for pointer, key, wheel, scroll, touch
  and Back/Forward, shares the time with the other tabs through localStorage
  (`op_last_activity`; `localStore()` drops a refused read or write instead
  of throwing, since this runs on every signed-in page), and posts
  `/api/auth/activity` at most once a minute while the user is active (every
  half limit for a limit under two minutes, as in tests).
- At the limit the page loads `/api/auth/expired?reason=idle&next=<page>`,
  which clears the cookies and goes on to `/sign-in?next=<page>&reason=idle`,
  which says why. It checks again when the tab is shown or focused, because
  timers stop while a laptop sleeps.
- Neither the page nor the proxy calls the API's sign-out: it ends every
  session of the user, in other browsers too (test API, 2026-11-25), so an
  idle tab would sign out a browser in use. Only this browser's cookies go.
- A request after the limit (a tab opened again later) is ended by the
  proxy, as above. The sign-in, sign-up and reset pages just open; an API
  route answers as for a guest (401 with `signIn: true`).

## Google sign-in

With `GOOGLE_CLIENT_SECRET` set, the choosers draw Google like Apple and
Email. A click opens Google's authorization-code popup (Google Identity
Services `initCodeClient`, opened inside the click so popup blockers allow
it). `POST /api/auth/google/code` exchanges the code with Google (redirect
URI `postmessage`) for the ID token and signs in exactly as
`/api/auth/google` does; that token has no nonce, which the API does not
require. Without the secret the pages show Google's own button, which gives
the ID token directly; it is drawn in English for every visitor
(`locale: "en"`), not in the browser's language. The code and the tokens are
never logged.

## Scripts and the ASL

`src/lib/api/op/scripts.ts` reads `/user/v1/escripts/` once per request and
maps it for the pages (`features/scripts/model`). A script page is opened by
an opaque id (the first 16 hex characters of the SHA-256 of the token), so
tokens never appear in URLs. The QR code is drawn on the server as SVG.

Only an eScript (`etp_tag` true) with the status Active shows its QR code,
View QR-Code and Share (the ADHA rule); a paper or inactive script never
does, and the page keeps its token as text. View QR-Code on My Scripts
opens the script's page with `?qr=1`, which opens the QR popup and is then
dropped from the address.

ASL calls need a MySL token from `/government/v1/token-exchange`. It is kept
in `op_mysl` until 2 minutes before it expires. If MySL refuses it, a new one
is fetched once.

Hiding or showing an ASL script PUTs the visibility, then pulls the ASL again
so the list shows the API's own state.

The API has no archive, so archived scripts are kept per browser in
`op_archived` (opaque ids only). They leave the main list and show under the
"Archived" filter; deleting a script also takes it out of the archive.

**Background sync.** Opening My Scripts or Home posts `/api/scripts/sync`,
which pulls the ASL and then calls `/user/v1/refresh/`. Only when the list
changed does the page shown by then render again, even if the user has moved
on. The `op_sync` cookie limits this to once every 10 minutes per user. A
reload or a second tab that arrives while a sync runs waits for it.

## Version check

After the page loads, the browser asks `/api/app/version`, which sends
`OP_APP_VERSION` to `/user/v1/version/verification`. If the API answers 426,
every page is covered by "Update required" until it is reloaded. Any other
failure counts as supported. Answers are cached for 10 minutes (60 s after a
failure).

## Back

Every on-screen Back is a `GoBackLink` (`src/components/navigation`). A
click goes where the browser's Back goes: the screen before this one in this
tab, shown from the client cache at its scroll position (`goBack`,
`src/lib/navigation/go-back.ts`, through the Navigation API). It skips
entries of the same screen (`router.push` plus `router.refresh` can leave
two). A double click or double tap goes back once: the entry is reached by
key, and since the screen it returns to shows at once, the rest of the
double click, or a second tap on the same spot within half a second, is
dropped. It never leaves the site, and never steps from a signed-in page
(Home, Account, My Scripts, Scheduler, Compliance) back to a sign-in,
sign-up or Forgot password page, or the other way: the user signed in or out
in between.

When it cannot go back (the tab's first page, as from a new tab, a bookmark
or an email; a browser without the Navigation API: Safari before 26.2,
Firefox before 147), the link opens its `href`, the screen's parent: an
article's category, My Scripts, the account hub, the landing page from the
choosers. With the Navigation API the parent replaces the screen, so the next
Back goes on up (category, then Help Center) instead of back to it. A middle
click or a new tab opens the same `href`.

Steps inside one page (Forgot password, Connect ASL, Change Password's PIN)
are buttons that go one step back.

## Mock mode

With `NEXT_PUBLIC_API_MOCKING=enabled`, every module in `src/lib/api/op` takes
its mock branch (`mock-identity.ts`, `mock-scripts.ts`). It answers in the
API's own shapes, as the design's demo user, with no network calls. It exists
to compare the screens with the design and to work without the API. It is
never for production.

## Hidden screens

`showHiddenScreens()` (`src/lib/features.ts`) is true when `HIDDEN_SCREENS=enabled`
or the browser has the `op_hidden_screens` cookie from
`/api/preview?hidden=1`. Hidden pages answer 404 otherwise, and their links
are not rendered.

Med Scheduler and Compliance keep their data in the browser's localStorage
(Zustand stores in `features/scheduler/model` and `features/compliance/model`)
until the API has endpoints for them. Each store saves under
`<name>:<key>`, the key an opaque hash of the user id
(`src/lib/user-storage.ts`), so accounts that share a browser never see each
other's data. The root layout gives the client the signed-in user's key
(`UserKeyProvider`), so a store loads at once; it still asks `/api/auth/me`
and switches if another tab signed in as someone else. After a sign-in or
sign-out in this tab, until the next server render, a store loads nothing
until `/api/auth/me` answers. The data does not leave the browser: another
browser or device starts empty.

The Compliance reports, and the Compliance card on Home, are computed in the
browser from those stores (`features/compliance/model/report.ts`). Only the
refill cards come from the API.

## Folders

| Path                  | What                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------- |
| `src/app/(marketing)` | landing page, signed-in Home, Terms of Use, Privacy Policy (text in `features/legal/data`)      |
| `src/app/(auth)`      | sign-in, sign-up, forgot password, and the hidden PIN, biometric and splash screens             |
| `src/app/(store)`     | My Scripts, Account, Help Center, and the hidden Med Scheduler and Compliance                   |
| `src/app/api`         | the site's server routes: `auth`, `account`, `scripts`, `app`, `preview`                        |
| `src/lib/api/op`      | API client, one module per area, mock answers                                                   |
| `src/lib/auth`        | session cookies                                                                                 |
| `src/features/<area>` | components, `api` (calls to the site's routes), `model` (types, zod, mapping), `server` helpers |
| `src/components`      | shared UI (`ui`) and layout (header, footer, drawer)                                            |
| `src/config`          | environment variables, checked with zod                                                         |

## Conventions

- Server data stays on the server; a change re-renders the page with
  `router.refresh()`. Zustand only holds UI state and the local-only stores
  above.
- A click shows a loading screen at once: Home has its own `loading.tsx` and
  the store group a generic one. Pages seen in the last 30 s show again from
  the client cache (`staleTimes` in `next.config.ts`); `router.refresh()`
  empties it, so every change, sign-in, sign-up and sign-out calls it.
- Every value from the design lives in `src/app/globals.css`.
- On phones, text wraps and cards fit the screen, even where the design's
  phone frame lets them run off it or cuts a line with an ellipsis.
- Tests sit next to the code (`*.test.ts(x)`).
- Conventional Commits in English (commitlint).
