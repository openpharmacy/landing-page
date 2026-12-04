import "server-only";

const MAX_LENGTH = 255;

type Names = { name?: string; surname?: string };

export function googleNames(idToken: string): Names {
  let claims: unknown;
  try {
    const payload = idToken.split(".")[1] ?? "";
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return {};
  }
  if (!claims || typeof claims !== "object") return {};

  const { given_name, family_name } = claims as Record<string, unknown>;
  const names: Names = {};
  const name = clean(given_name);
  const surname = clean(family_name);
  if (name) names.name = name;
  if (surname) names.surname = surname;
  return names;
}

function clean(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cut = value
    .trim()
    .slice(0, MAX_LENGTH)
    .replace(/[\uD800-\uDBFF]$/, "");
  return cut.trim() || undefined;
}
