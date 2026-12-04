export type ProviderToken = {
  id_token: string;
  nonce: string;
  name?: string;
  surname?: string;
};

export type PreparedProvider = { request: () => Promise<ProviderToken> };

export type GoogleButton = {
  render: (parent: HTMLElement, width: number) => void;
};

export type GoogleCodeClient = { request: () => Promise<string> };

export const CANCELLED = "cancelled";

const GOOGLE_FAILED = "Google sign-in failed. Please try again.";
const GOOGLE_BLOCKED =
  "Google's sign-in window could not open. Allow pop-ups for this site and try again.";

const GOOGLE_SRC = "https://accounts.google.com/gsi/client";
const APPLE_SRC =
  "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";

type GoogleAccountsId = {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    nonce: string;
    context: "signin" | "signup";
    ux_mode: "popup";
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type: "standard";
      theme: "outline";
      size: "large";
      text: "signin_with" | "signup_with";
      shape: "rectangular";
      logo_alignment: "center";
      width: number;
      locale: string;
    },
  ) => void;
};

type GoogleOAuth2 = {
  initCodeClient: (config: {
    client_id: string;
    scope: string;
    ux_mode: "popup";
    select_account: boolean;
    callback: (response: { code?: string; error?: string }) => void;
    error_callback: (error: { type?: string }) => void;
  }) => { requestCode: () => void };
};

type AppleIdAuth = {
  init: (config: {
    clientId: string;
    scope: string;
    redirectURI: string;
    usePopup: boolean;
    nonce: string;
  }) => void;
  signIn: () => Promise<{
    authorization: { id_token: string };
    user?: { name?: { firstName?: string; lastName?: string } };
  }>;
};

declare global {
  interface Window {
    google?: { accounts: { id?: GoogleAccountsId; oauth2?: GoogleOAuth2 } };
    AppleID?: { auth: AppleIdAuth };
  }
}

const scripts = new Map<string, Promise<void>>();

export function loadScript(src: string): Promise<void> {
  let loading = scripts.get(src);
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scripts.delete(src);
        reject(new Error(`Could not load ${src}`));
      };
      document.head.append(script);
    });
    scripts.set(src, loading);
  }
  return loading;
}

export async function createNonce(): Promise<{ raw: string; hashed: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(raw),
  );
  const hashed = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return { raw, hashed };
}

export async function prepareGoogle(
  clientId: string,
  context: "signin" | "signup",
  onToken: (token: ProviderToken) => void,
): Promise<GoogleButton> {
  if (!window.google) await loadScript(GOOGLE_SRC);
  const id = window.google?.accounts.id;
  if (!id) throw new Error("Google sign-in did not load");
  const nonce = await createNonce();

  id.initialize({
    client_id: clientId,
    nonce: nonce.hashed,
    context,
    ux_mode: "popup",
    callback: ({ credential }) => {
      if (credential) onToken({ id_token: credential, nonce: nonce.raw });
    },
  });

  return {
    render: (parent, width) =>
      id.renderButton(parent, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: context === "signup" ? "signup_with" : "signin_with",
        shape: "rectangular",
        logo_alignment: "center",
        width,
        locale: "en",
      }),
  };
}

export async function prepareGoogleCode(
  clientId: string,
): Promise<GoogleCodeClient> {
  if (!window.google?.accounts.oauth2) await loadScript(GOOGLE_SRC);
  const oauth2 = window.google?.accounts.oauth2;
  if (!oauth2) throw new Error("Google sign-in did not load");

  let pending: {
    resolve: (code: string) => void;
    reject: (error: Error) => void;
  } | null = null;
  const settle = (code: string | null, message = GOOGLE_FAILED) => {
    const current = pending;
    pending = null;
    if (code) current?.resolve(code);
    else current?.reject(new Error(message));
  };

  const client = oauth2.initCodeClient({
    client_id: clientId,
    scope: "openid email profile",
    ux_mode: "popup",
    select_account: true,
    callback: ({ code, error }) => {
      if (code) settle(code);
      else settle(null, error === "access_denied" ? CANCELLED : GOOGLE_FAILED);
    },
    error_callback: ({ type }) =>
      settle(
        null,
        type === "popup_closed"
          ? CANCELLED
          : type === "popup_failed_to_open"
            ? GOOGLE_BLOCKED
            : GOOGLE_FAILED,
      ),
  });

  return {
    request() {
      settle(null, CANCELLED);
      return new Promise<string>((resolve, reject) => {
        pending = { resolve, reject };
        client.requestCode();
      });
    },
  };
}

export async function prepareApple(
  servicesId: string,
): Promise<PreparedProvider> {
  if (!window.AppleID) await loadScript(APPLE_SRC);
  const auth = window.AppleID?.auth;
  if (!auth) throw new Error("Apple sign-in did not load");
  const nonce = await createNonce();

  auth.init({
    clientId: servicesId,
    scope: "name email",
    redirectURI: `${window.location.origin}/sign-in`,
    usePopup: true,
    nonce: nonce.hashed,
  });

  return {
    async request() {
      let response;
      try {
        response = await auth.signIn();
      } catch (error) {
        const code = (error as { error?: unknown } | null)?.error;
        throw new Error(
          code === "popup_closed_by_user" || code === "user_cancelled_authorize"
            ? CANCELLED
            : "Apple sign-in failed. Please try again.",
        );
      }
      return {
        id_token: response.authorization.id_token,
        nonce: nonce.raw,
        name: response.user?.name?.firstName || undefined,
        surname: response.user?.name?.lastName || undefined,
      };
    },
  };
}
