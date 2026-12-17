import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { isMockingEnabled } from "@/config/env";
import { idleTimeoutMinutes } from "@/config/server-env";
import { jwtExpiry } from "@/lib/api/op/client";
import { refreshToken } from "@/lib/api/op/identity";
import {
  ACTIVE_COOKIE,
  cookieOptions,
  DEVICE_COOKIE,
  DEVICE_MAX_AGE,
  REFRESH_COOKIE,
  REMEMBER_COOKIE,
  SESSION_COOKIE,
  SESSION_COOKIES,
  sessionMaxAge,
  UID_COOKIE,
  USER_COOKIE,
} from "@/lib/auth/session";
import { HIDDEN_SCREENS_COOKIE } from "@/lib/features";
import { siteHost } from "@/lib/redirect";

const REFRESH_MARGIN_MS = 2 * 60_000;

export async function proxy(request: NextRequest) {
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    isCrossSite(request)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const set: [string, string, number | undefined][] = [];
  const remove: string[] = [];

  if (!request.cookies.has(DEVICE_COOKIE)) {
    set.push([DEVICE_COOKIE, crypto.randomUUID(), DEVICE_MAX_AGE]);
  }

  const idToken = request.cookies.get(SESSION_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  const uid = request.cookies.get(UID_COOKIE)?.value;
  const remember = request.cookies.get(REMEMBER_COOKIE)?.value ?? "1";

  const now = Date.now();
  const lastActive = Number(request.cookies.get(ACTIVE_COOKIE)?.value);
  const tracked = lastActive > 0;
  const idle =
    !!idToken && tracked && now - lastActive >= idleTimeoutMinutes() * 60_000;
  if (idle) {
    remove.push(...SESSION_COOKIES);
  } else if (idToken && (!tracked || isActivity(request))) {
    set.push([ACTIVE_COOKIE, String(now), sessionMaxAge(remember)]);
  }

  if (
    !idle &&
    !isMockingEnabled &&
    idToken &&
    jwtExpiry(idToken) - Date.now() < REFRESH_MARGIN_MS
  ) {
    const deviceId =
      request.cookies.get(DEVICE_COOKIE)?.value ?? set[0]?.[1] ?? "";
    if (refresh && uid) {
      try {
        const renewed = await refreshToken(refresh, uid, deviceId);
        const maxAge = sessionMaxAge(remember);
        set.push([SESSION_COOKIE, renewed.idToken, maxAge]);
        set.push([REFRESH_COOKIE, renewed.refreshToken, maxAge]);
        set.push([UID_COOKIE, renewed.userId || uid, maxAge]);
        set.push([REMEMBER_COOKIE, remember, maxAge]);
        const user = request.cookies
          .get(USER_COOKIE)
          ?.value.replace(/%/g, "\\u0025");
        if (user) set.push([USER_COOKIE, user, maxAge]);
      } catch (error) {
        if (isHttpError(error)) remove.push(...SESSION_COOKIES);
      }
    } else {
      remove.push(...SESSION_COOKIES);
    }
  }

  for (const [name, value] of set) request.cookies.set(name, value);
  for (const name of remove) request.cookies.delete(name);

  const { pathname } = request.nextUrl;
  const signedIn = request.cookies.has(SESSION_COOKIE);
  const response =
    idle && !pathname.startsWith("/api/") && !isAuthPage(pathname)
      ? redirectToSignIn(request, "idle")
      : !signedIn && pathname === "/home"
        ? NextResponse.redirect(new URL("/", request.url))
        : !signedIn && needsSignIn(request)
          ? redirectToSignIn(request)
          : NextResponse.next({ request });

  for (const [name, value, maxAge] of set) {
    response.cookies.set(name, value, cookieOptions(maxAge));
  }
  for (const name of remove) response.cookies.delete(name);
  return response;
}

function isCrossSite(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  try {
    return new URL(origin).host !== siteHost(request);
  } catch {
    return true;
  }
}

const within = (pathname: string, section: string) =>
  pathname === section || pathname.startsWith(`${section}/`);

function needsSignIn(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (within(pathname, "/account") || within(pathname, "/scripts")) {
    return true;
  }
  const hiddenShown =
    request.cookies.get(HIDDEN_SCREENS_COOKIE)?.value === "1" ||
    process.env.HIDDEN_SCREENS === "enabled";
  return (
    hiddenShown &&
    (within(pathname, "/scheduler") || within(pathname, "/compliance"))
  );
}

const isAuthPage = (pathname: string) =>
  ["/sign-in", "/sign-up", "/forgot-password"].some((page) =>
    within(pathname, page),
  );

function isActivity(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return (
      ["POST", "PUT", "PATCH", "DELETE"].includes(request.method) &&
      pathname !== "/api/scripts/sync"
    );
  }
  if (request.method !== "GET") return false;
  const purpose =
    request.headers.get("sec-purpose") ?? request.headers.get("purpose");
  if (purpose?.includes("prefetch")) return false;
  const mode = request.headers.get("sec-fetch-mode");
  if (mode) return mode === "navigate";
  return request.headers.get("accept")?.includes("text/html") ?? false;
}

function redirectToSignIn(request: NextRequest, reason?: "idle") {
  const url = request.nextUrl.clone();
  url.pathname = "/sign-in";
  url.search = "";
  url.searchParams.set(
    "next",
    request.nextUrl.pathname + request.nextUrl.search,
  );
  if (reason) url.searchParams.set("reason", reason);
  return NextResponse.redirect(url);
}

function isHttpError(error: unknown) {
  return (
    !!error &&
    typeof error === "object" &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
  );
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|images/|mockServiceWorker.js).*)",
  ],
};
