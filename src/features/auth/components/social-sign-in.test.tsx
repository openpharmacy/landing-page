import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { SignInOptions } from "./sign-in-options";
import { SignUpOptions } from "./sign-up-options";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

const actions = vi.hoisted(() => ({
  signInWithProvider: vi.fn(),
  signInWithGoogleCode: vi.fn(),
}));
vi.mock("../hooks/use-auth-actions", () => ({
  useAuthActions: () => actions,
}));

const home = vi.hoisted(() => ({ scrollHomeToTop: vi.fn() }));
vi.mock("../model/home", () => home);

const mode = vi.hoisted(() => ({ mock: false }));
vi.mock("@/config/env", () => ({
  get isMockingEnabled() {
    return mode.mock;
  },
}));

const sdk = vi.hoisted(() => ({
  prepareGoogle: vi.fn(),
  prepareGoogleCode: vi.fn(),
  prepareApple: vi.fn(),
}));
vi.mock("../api/provider-sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/provider-sdk")>()),
  ...sdk,
}));

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

type Token = { id_token: string; nonce: string };

function fakeGoogle() {
  let onToken: (token: Token) => void = () => {};
  const draw = vi.fn((parent: HTMLElement) => {
    const button = document.createElement("button");
    button.textContent = "Google's button";
    parent.append(button);
  });
  sdk.prepareGoogle.mockImplementation(
    async (_id: string, _context: string, callback: (token: Token) => void) => {
      onToken = callback;
      return { render: draw };
    },
  );
  return {
    draw,
    signIn: (token: Token) => act(() => onToken(token)),
  };
}

beforeEach(() => {
  mode.mock = false;
  push.mockClear();
  refresh.mockClear();
  actions.signInWithProvider.mockReset();
  actions.signInWithGoogleCode.mockReset();
  sdk.prepareGoogle.mockReset();
  sdk.prepareGoogleCode.mockReset();
  sdk.prepareApple.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("mock mode", () => {
  beforeEach(() => {
    mode.mock = true;
  });

  it("signs in through the mock account chooser and the real route", async () => {
    actions.signInWithProvider.mockResolvedValue({
      user: { id: "demo", email: "j@e.com" },
      isNewUser: false,
    });
    render(<SignInOptions next="/scripts" />);
    click("Sign in with Google");
    fireEvent.click(screen.getByRole("button", { name: /cody\.b@gmail\.com/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/home"));
    expect(actions.signInWithProvider).toHaveBeenCalledWith("google", {
      id_token: expect.any(String),
    });
    expect(sdk.prepareGoogle).not.toHaveBeenCalled();
  });

  it("keeps the mock account chooser when the server has Google's secret", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client-1");
    render(<SignInOptions next={null} googleCode />);
    click("Sign in with Google");
    expect(
      screen.getByRole("button", { name: /cody\.b@gmail\.com/ }),
    ).toBeInTheDocument();
    expect(sdk.prepareGoogleCode).not.toHaveBeenCalled();
  });

  it("continues sign-up to the name step with the picked account", async () => {
    actions.signInWithProvider.mockResolvedValue({
      user: { id: "demo", email: "j@e.com" },
      isNewUser: false,
    });
    render(<SignUpOptions next={null} />);
    click("Sign up with Google");
    fireEvent.click(screen.getByRole("button", { name: /cody\.b@gmail\.com/ }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/sign-up/google?first=Cody&last=Banks",
      ),
    );
  });

  it("keeps ?next= through the name step", async () => {
    actions.signInWithProvider.mockResolvedValue({
      user: { id: "demo", email: "j@e.com" },
      isNewUser: false,
    });
    render(<SignUpOptions next="/scripts" />);
    click("Sign up with Google");
    fireEvent.click(screen.getByRole("button", { name: /cody\.b@gmail\.com/ }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/sign-up/google?first=Cody&last=Banks&next=%2Fscripts",
      ),
    );
  });
});

describe("real mode", () => {
  it("says Google and Apple are not available without client ids", () => {
    render(<SignInOptions next={null} />);
    click("Sign in with Google");
    expect(
      screen.getByText("Social sign-in isn't available yet."),
    ).toBeInTheDocument();
    click("Sign in with Apple");
    expect(
      screen.getByText("Social sign-in isn't available yet."),
    ).toBeInTheDocument();
    expect(sdk.prepareGoogle).not.toHaveBeenCalled();
    expect(sdk.prepareApple).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows Google's button in place of ours and goes Home after its sign-in", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client-1");
    const google = fakeGoogle();
    actions.signInWithProvider.mockResolvedValue({
      user: { id: "u-1", email: "g@b.com" },
      isNewUser: false,
    });

    render(<SignInOptions next="/account" />);
    await waitFor(() => expect(google.draw).toHaveBeenCalled());
    expect(sdk.prepareGoogle).toHaveBeenCalledWith(
      "client-1",
      "signin",
      expect.any(Function),
    );
    expect(
      screen.queryByRole("button", { name: "Sign in with Google" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Google's button" }),
    ).toBeInTheDocument();

    await google.signIn({ id_token: "google-token", nonce: "raw-nonce" });
    await waitFor(() => expect(push).toHaveBeenCalledWith("/home"));
    expect(actions.signInWithProvider).toHaveBeenCalledWith("google", {
      id_token: "google-token",
      nonce: "raw-nonce",
    });
  });

  it("sends a new Apple user to the name step", async () => {
    vi.stubEnv("NEXT_PUBLIC_APPLE_SERVICES_ID", "services-1");
    const request = vi.fn().mockResolvedValue({
      id_token: "apple-token",
      nonce: "raw-nonce",
      name: "Gail",
      surname: "Ng",
    });
    sdk.prepareApple.mockResolvedValue({ request });
    actions.signInWithProvider.mockResolvedValue({
      user: { id: "u-1", email: "g@b.com" },
      isNewUser: true,
    });

    render(<SignInOptions next="/account" />);
    await waitFor(() => expect(sdk.prepareApple).toHaveBeenCalled());
    await Promise.resolve();
    click("Sign in with Apple");
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/sign-up/google?next=%2Faccount"),
    );
    expect(actions.signInWithProvider).toHaveBeenCalledWith(
      "apple",
      expect.objectContaining({ name: "Gail", surname: "Ng" }),
    );
  });

  it("signs an existing account in from sign-up and goes Home, not to ?next=", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client-1");
    const google = fakeGoogle();
    actions.signInWithProvider.mockResolvedValue({
      user: { id: "u-1", email: "g@b.com" },
      isNewUser: false,
    });
    render(<SignUpOptions next="/scripts" />);
    await waitFor(() => expect(google.draw).toHaveBeenCalled());
    expect(sdk.prepareGoogle).toHaveBeenCalledWith(
      "client-1",
      "signup",
      expect.any(Function),
    );
    await google.signIn({ id_token: "t", nonce: "n" });
    await waitFor(() => expect(push).toHaveBeenCalledWith("/home"));
  });

  it("sends a new account from sign-up to the name step with ?next=", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client-1");
    const google = fakeGoogle();
    actions.signInWithProvider.mockResolvedValue({
      user: { id: "u-1", email: "g@b.com" },
      isNewUser: true,
    });
    render(<SignUpOptions next="/scripts" />);
    await waitFor(() => expect(google.draw).toHaveBeenCalled());
    await google.signIn({ id_token: "t", nonce: "n" });
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/sign-up/google?next=%2Fscripts"),
    );
  });

  it("draws Google's button once its script has loaded", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client-1");
    const draw = vi.fn();
    let loaded: (button: unknown) => void = () => {};
    sdk.prepareGoogle.mockReturnValue(
      new Promise((resolve) => {
        loaded = resolve;
      }),
    );
    render(<SignInOptions next={null} />);
    click("Sign in with Google");
    expect(screen.queryByText(/isn't available/)).not.toBeInTheDocument();
    expect(screen.queryByText(/could not load/)).not.toBeInTheDocument();

    await act(async () => loaded({ render: draw }));
    expect(draw).toHaveBeenCalledOnce();
    expect(sdk.prepareGoogle).toHaveBeenCalledOnce();
  });

  it("tries a script that failed to load again on the next click", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client-1");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const draw = vi.fn();
    sdk.prepareGoogle
      .mockRejectedValueOnce(new Error("Could not load"))
      .mockRejectedValueOnce(new Error("Could not load"))
      .mockResolvedValue({ render: draw });
    render(<SignInOptions next={null} />);
    await waitFor(() => expect(sdk.prepareGoogle).toHaveBeenCalledTimes(1));
    click("Sign in with Google");
    expect(
      await screen.findByText(
        "Google sign-in could not load. Check your connection and try again.",
      ),
    ).toBeInTheDocument();
    click("Sign in with Google");
    await waitFor(() => expect(draw).toHaveBeenCalled());
    expect(sdk.prepareGoogle).toHaveBeenCalledTimes(3);
  });

  it("shows the API's message when it refuses the token", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client-1");
    const google = fakeGoogle();
    actions.signInWithProvider.mockRejectedValue(
      new ApiError({
        status: 401,
        message: "Invalid Credentials. Please try again.",
        code: "http_401",
      }),
    );
    render(<SignUpOptions next={null} />);
    await waitFor(() => expect(google.draw).toHaveBeenCalled());
    await google.signIn({ id_token: "t", nonce: "n" });
    expect(
      await screen.findByText("Invalid Credentials. Please try again."),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("says nothing when the user closes Apple's window", async () => {
    vi.stubEnv("NEXT_PUBLIC_APPLE_SERVICES_ID", "services-1");
    sdk.prepareApple.mockResolvedValue({
      request: vi.fn().mockRejectedValue(new Error("cancelled")),
    });
    render(<SignInOptions next={null} />);
    await waitFor(() => expect(sdk.prepareApple).toHaveBeenCalled());
    await Promise.resolve();
    click("Sign in with Apple");
    await Promise.resolve();
    expect(actions.signInWithProvider).not.toHaveBeenCalled();
    expect(screen.queryByText(/isn't available/)).not.toBeInTheDocument();
  });
});

describe("real mode, with Google's client secret on the server", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client-1");
  });

  async function codePopup(request: () => Promise<string>) {
    const client = { request: vi.fn(request) };
    sdk.prepareGoogleCode.mockResolvedValue(client);
    return client;
  }

  async function loaded() {
    await waitFor(() => expect(sdk.prepareGoogleCode).toHaveBeenCalled());
    await act(async () => {});
  }

  it("keeps our Google button and opens Google's popup inside the click", async () => {
    const client = await codePopup(async () => "4/code-1");
    actions.signInWithGoogleCode.mockResolvedValue({
      user: { id: "u-1", email: "g@b.com" },
      isNewUser: false,
    });
    render(<SignInOptions next="/account" googleCode />);
    await loaded();
    expect(sdk.prepareGoogleCode).toHaveBeenCalledWith("client-1");
    expect(sdk.prepareGoogle).not.toHaveBeenCalled();

    click("Sign in with Google");
    expect(client.request).toHaveBeenCalledOnce();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/home"));
    expect(home.scrollHomeToTop).toHaveBeenCalled();
    expect(actions.signInWithGoogleCode).toHaveBeenCalledWith("4/code-1");
    expect(actions.signInWithProvider).not.toHaveBeenCalled();
  });

  it("sends a new account from sign-up to the name step", async () => {
    await codePopup(async () => "4/code-1");
    actions.signInWithGoogleCode.mockResolvedValue({
      user: { id: "u-1", email: "g@b.com" },
      isNewUser: true,
    });
    render(<SignUpOptions next={null} googleCode />);
    await loaded();
    click("Sign up with Google");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/sign-up/google"));
  });

  it("says nothing when the user closes Google's window", async () => {
    await codePopup(async () => {
      throw new Error("cancelled");
    });
    render(<SignInOptions next={null} googleCode />);
    await loaded();
    click("Sign in with Google");
    await act(async () => {});
    expect(actions.signInWithGoogleCode).not.toHaveBeenCalled();
    expect(
      screen.queryByText(/failed|isn't available|could not/),
    ).not.toBeInTheDocument();
  });

  it("shows the message when Google or the API refuses", async () => {
    await codePopup(async () => "4/used");
    actions.signInWithGoogleCode.mockRejectedValue(
      new ApiError({
        status: 401,
        message: "Google sign-in failed. Please try again.",
        code: "http_401",
      }),
    );
    render(<SignUpOptions next={null} googleCode />);
    await loaded();
    click("Sign up with Google");
    expect(
      await screen.findByText("Google sign-in failed. Please try again."),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("opens the popup once its script has loaded when clicked before", async () => {
    const request = vi.fn(async () => "4/code-1");
    let resolve: (client: unknown) => void = () => {};
    sdk.prepareGoogleCode.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    actions.signInWithGoogleCode.mockResolvedValue({
      user: { id: "u-1", email: "g@b.com" },
      isNewUser: false,
    });
    render(<SignInOptions next={null} googleCode />);
    click("Sign in with Google");
    expect(request).not.toHaveBeenCalled();
    await act(async () => resolve({ request }));
    expect(request).toHaveBeenCalledOnce();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/home"));
    expect(sdk.prepareGoogleCode).toHaveBeenCalledOnce();
  });

  it("says Google is not available without a client id", () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "");
    render(<SignInOptions next={null} googleCode />);
    click("Sign in with Google");
    expect(
      screen.getByText("Social sign-in isn't available yet."),
    ).toBeInTheDocument();
    expect(sdk.prepareGoogleCode).not.toHaveBeenCalled();
  });
});

describe("our Google button", () => {
  const iconSize = (button: HTMLElement) => {
    const icon = button.querySelector("img");
    return [icon?.getAttribute("width"), icon?.getAttribute("height")];
  };

  it.each([
    ["in", SignInOptions],
    ["up", SignUpOptions],
  ] as const)("is drawn like Apple's on sign-%s", (way, Options) => {
    render(<Options next={null} googleCode />);
    const google = screen.getByRole("button", {
      name: `Sign ${way} with Google`,
    });
    const apple = screen.getByRole("button", {
      name: `Sign ${way} with Apple`,
    });
    expect(google.className).toBe(apple.className);
    expect(iconSize(google)).toEqual(["24", "24"]);
    expect(iconSize(apple)).toEqual(["24", "24"]);
  });
});

describe("links", () => {
  const href = (name: string) =>
    screen.getByRole("link", { name }).getAttribute("href");

  it("keeps ?next= from sign-in to sign-up", () => {
    const { unmount } = render(<SignInOptions next="/scripts" />);
    expect(href("Sign up")).toBe("/sign-up?next=%2Fscripts");
    unmount();
    render(<SignInOptions next={null} />);
    expect(href("Sign up")).toBe("/sign-up");
  });

  it("keeps ?next= on the sign-up chooser's links", () => {
    const { unmount } = render(<SignUpOptions next="/scripts" />);
    expect(href("Sign up with Email")).toBe("/sign-up/email?next=%2Fscripts");
    expect(href("Sign in")).toBe("/sign-in?next=%2Fscripts");
    unmount();
    render(<SignUpOptions next={null} />);
    expect(href("Sign up with Email")).toBe("/sign-up/email");
    expect(href("Sign in")).toBe("/sign-in");
  });
});
