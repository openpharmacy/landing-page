import { afterEach, describe, expect, it, vi } from "vitest";

import { exchangeGoogleCode, GoogleCodeRefused } from "./google-code";

const CLIENT = { id: "client-1.apps.googleusercontent.com", secret: "s-1" };

function google(status: number, body: unknown) {
  const fetch = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("exchangeGoogleCode", () => {
  it("sends the code, the client and the popup's redirect URI to Google", async () => {
    const fetch = google(200, { id_token: "id-1", access_token: "at-1" });
    await expect(exchangeGoogleCode("4/code-1", CLIENT)).resolves.toBe("id-1");

    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(init.method).toBe("POST");
    expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({
      code: "4/code-1",
      client_id: CLIENT.id,
      client_secret: "s-1",
      redirect_uri: "postmessage",
      grant_type: "authorization_code",
    });
  });

  it("names Google's reason when it refuses the code", async () => {
    google(400, {
      error: "invalid_grant",
      error_description: "Bad Request",
    });
    const refused = exchangeGoogleCode("4/used", CLIENT);
    await expect(refused).rejects.toBeInstanceOf(GoogleCodeRefused);
    await expect(refused).rejects.toMatchObject({ reason: "invalid_grant" });
  });

  it("keeps only a short code as the reason", async () => {
    google(401, { error: "4/used was refused" });
    await expect(exchangeGoogleCode("4/used", CLIENT)).rejects.toMatchObject({
      reason: "http_401",
    });
  });

  it("fails without a reason Google gave when Google is down or sends no ID token", async () => {
    google(503, null);
    const down = exchangeGoogleCode("4/code-1", CLIENT);
    await expect(down).rejects.toThrow("answered 503");
    await expect(down).rejects.not.toBeInstanceOf(GoogleCodeRefused);

    google(200, { access_token: "at-1" });
    await expect(exchangeGoogleCode("4/code-1", CLIENT)).rejects.toThrow(
      "without an ID token",
    );
  });
});
