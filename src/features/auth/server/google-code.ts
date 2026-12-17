import "server-only";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const TIMEOUT_MS = 30_000;

export class GoogleCodeRefused extends Error {
  constructor(readonly reason: string) {
    super("Google refused the sign-in code");
  }
}

export async function exchangeGoogleCode(
  code: string,
  client: { id: string; secret: string },
): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: client.id,
      client_secret: client.secret,
      redirect_uri: "postmessage",
      grant_type: "authorization_code",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data: unknown = await res.json().catch(() => null);
  const { id_token: idToken, error } = (data ?? {}) as Record<string, unknown>;

  if (res.ok && typeof idToken === "string" && idToken) return idToken;
  if (res.status >= 400 && res.status < 500) {
    throw new GoogleCodeRefused(
      typeof error === "string" && /^\w{1,64}$/.test(error)
        ? error
        : `http_${res.status}`,
    );
  }
  throw new Error(
    res.ok
      ? "Google answered without an ID token"
      : `Google's token endpoint answered ${res.status}`,
  );
}
