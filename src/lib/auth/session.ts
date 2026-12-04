import "server-only";

import { cookies } from "next/headers";

import { isMockingEnabled } from "@/config/env";
import type { AuthResponse } from "@/lib/api/op/identity";
import { DEMO_EMAIL } from "@/lib/api/op/mock-identity";

export const SESSION_COOKIE = "op_session";
export const REFRESH_COOKIE = "op_refresh";
export const UID_COOKIE = "op_uid";
export const USER_COOKIE = "op_user";
export const DEVICE_COOKIE = "op_device";
export const MYSL_COOKIE = "op_mysl";
export const SYNC_COOKIE = "op_sync";
export const REMEMBER_COOKIE = "op_remember";
export const LAST_USER_COOKIE = "op_last_user";
export const ACTIVE_COOKIE = "op_active";
export const REMEMBERED_EMAIL_COOKIE = "op_remembered_email";

export const SESSION_COOKIES = [
  SESSION_COOKIE,
  REFRESH_COOKIE,
  UID_COOKIE,
  USER_COOKIE,
  MYSL_COOKIE,
  SYNC_COOKIE,
  REMEMBER_COOKIE,
  ACTIVE_COOKIE,
];

export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
export const DEVICE_MAX_AGE = 60 * 60 * 24 * 400;

export type SignInMethod = "email" | "google" | "apple";

export type SessionProfile = {
  email: string;
  name: string;
  surname: string;
  emailVerified?: boolean;
  method?: SignInMethod;
};

export type Session = {
  uid: string;
  idToken: string;
  deviceId: string;
  profile: SessionProfile;
};

export type LastUser = { name: string; email: string };

export const cookieOptions = (maxAge?: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

export function sessionMaxAge(remember: string | undefined) {
  return remember === "0" ? undefined : SESSION_MAX_AGE;
}

const DEMO_PROFILE: SessionProfile = {
  email: DEMO_EMAIL,
  name: "John",
  surname: "Smith",
  emailVerified: true,
};

const isMethod = (value: unknown): value is SignInMethod =>
  value === "email" || value === "google" || value === "apple";

function readProfile(raw: string | undefined): SessionProfile | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<SessionProfile>;
    if (typeof value.email !== "string") return null;
    return {
      email: value.email,
      name: value.name ?? "",
      surname: value.surname ?? "",
      emailVerified: value.emailVerified !== false,
      ...(isMethod(value.method) && { method: value.method }),
    };
  } catch {
    return null;
  }
}

export function thirdPartyMethod(profile: SessionProfile) {
  return profile.method === "google" || profile.method === "apple"
    ? profile.method
    : null;
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const idToken = store.get(SESSION_COOKIE)?.value;
  if (!idToken) return null;
  const deviceId = store.get(DEVICE_COOKIE)?.value ?? "";

  if (isMockingEnabled && idToken === "demo") {
    return {
      uid: "demo",
      idToken,
      deviceId,
      profile: readProfile(store.get(USER_COOKIE)?.value) ?? DEMO_PROFILE,
    };
  }

  const uid = store.get(UID_COOKIE)?.value;
  const profile = readProfile(store.get(USER_COOKIE)?.value);
  if (!uid || !profile) return null;
  return { uid, idToken, deviceId, profile };
}

export async function getDeviceId(): Promise<string> {
  const store = await cookies();
  const existing = store.get(DEVICE_COOKIE)?.value;
  if (existing) return existing;
  const id = crypto.randomUUID();
  store.set(DEVICE_COOKIE, id, cookieOptions(DEVICE_MAX_AGE));
  return id;
}

export async function writeSession(
  auth: AuthResponse,
  { remember, method }: { remember?: boolean; method?: SignInMethod } = {},
): Promise<void> {
  const store = await cookies();
  const flag =
    remember === undefined
      ? store.get(REMEMBER_COOKIE)?.value
      : remember
        ? "1"
        : "0";
  const options = cookieOptions(sessionMaxAge(flag));
  store.set(REMEMBER_COOKIE, flag === "0" ? "0" : "1", options);
  store.set(SESSION_COOKIE, auth.idToken, options);
  store.set(REFRESH_COOKIE, auth.refreshToken, options);
  store.set(UID_COOKIE, auth.uid, options);
  store.set(ACTIVE_COOKIE, String(Date.now()), options);
  const kept = method ?? readProfile(store.get(USER_COOKIE)?.value)?.method;
  await writeProfile({
    email: auth.email,
    name: auth.name ?? "",
    surname: auth.surname ?? "",
    emailVerified: auth.email_verified !== false,
    ...(kept && { method: kept }),
  });
}

export async function writeProfile(profile: SessionProfile): Promise<void> {
  const store = await cookies();
  const remember = store.get(REMEMBER_COOKIE)?.value;
  store.set(
    USER_COOKIE,
    JSON.stringify(profile),
    cookieOptions(sessionMaxAge(remember)),
  );
  const lastUser: LastUser = {
    name: `${profile.name} ${profile.surname}`.trim(),
    email: profile.email,
  };
  store.set(
    LAST_USER_COOKIE,
    JSON.stringify(lastUser),
    cookieOptions(remember === "0" ? undefined : DEVICE_MAX_AGE),
  );
}

export async function getLastUser(): Promise<LastUser | null> {
  const raw = (await cookies()).get(LAST_USER_COOKIE)?.value;
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<LastUser>;
    if (typeof value.email !== "string" || !value.email) return null;
    return {
      email: value.email,
      name: typeof value.name === "string" ? value.name : "",
    };
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  for (const name of SESSION_COOKIES) store.delete(name);
}

export async function forgetLastUser(): Promise<void> {
  const store = await cookies();
  store.delete(LAST_USER_COOKIE);
  store.delete(REMEMBERED_EMAIL_COOKIE);
}

export async function rememberEmail(email: string | null): Promise<void> {
  const store = await cookies();
  if (email) {
    store.set(REMEMBERED_EMAIL_COOKIE, email, cookieOptions(DEVICE_MAX_AGE));
  } else {
    store.delete(REMEMBERED_EMAIL_COOKIE);
  }
}

export async function getRememberedEmail(): Promise<string | null> {
  const email = (await cookies()).get(REMEMBERED_EMAIL_COOKIE)?.value;
  return email?.includes("@") ? email : null;
}
