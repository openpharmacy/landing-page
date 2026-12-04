"use client";

import { Info } from "lucide-react";
import Link from "next/link";

import { Icon } from "@/components/ui/icon";

import { useSocialSignIn } from "../hooks/use-social-sign-in";
import { withNext } from "../model/next-path";
import { GoogleAccountModal } from "./google-account-modal";
import { GoogleSignInButton } from "./google-sign-in-button";
import { OptionButton } from "./option-button";
import { OrDivider } from "./or-divider";

export function SignInOptions({
  next,
  idleMinutes = null,
  googleCode = false,
}: {
  next: string | null;
  idleMinutes?: number | null;
  googleCode?: boolean;
}) {
  const social = useSocialSignIn("sign-in", next, googleCode);

  return (
    <>
      <div className="flex flex-col gap-8">
        {idleMinutes !== null && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-card border border-info-500/30 bg-info-500/5 px-4 py-3 text-body-14 text-secondary-900"
          >
            <Info
              className="mt-px size-5 shrink-0 text-info-500"
              strokeWidth={2}
            />
            <span>
              You were signed out after {idleMinutes}{" "}
              {idleMinutes === 1 ? "minute" : "minutes"} of inactivity.
            </span>
          </p>
        )}
        <div className="flex flex-col gap-2">
          <h1 className="text-h4-24 text-secondary-900 lg:text-display-32">
            Welcome back
          </h1>
          <p className="text-body-16 text-secondary-500">
            Log in to your OpenPharmacy account
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {social.googleButton ? (
            <GoogleSignInButton button={social.googleButton} />
          ) : (
            <OptionButton
              className="gap-2 lg:gap-[15px]"
              onClick={() => social.start("google")}
            >
              <Icon src="/icons/auth/google.svg" size={24} />
              Sign in with Google
            </OptionButton>
          )}
          <OptionButton
            className="gap-2 lg:gap-[15px]"
            onClick={() => social.start("apple")}
          >
            <Icon src="/icons/auth/apple.svg" size={24} />
            Sign in with Apple
          </OptionButton>
          {social.notice && (
            <p className="text-body-14 text-error-500">{social.notice}</p>
          )}
        </div>

        <OrDivider />

        <div className="flex flex-col gap-[23px]">
          <OptionButton
            className="gap-1"
            href={withNext("/sign-in/email", next)}
          >
            <Icon src="/icons/auth/envelope.svg" size={24} />
            Sign in with Email
          </OptionButton>
          <p className="text-center text-body-14 text-secondary-500">
            Don’t have an account yet?{" "}
            <Link
              href={withNext("/sign-up", next)}
              className="font-semibold text-info-500 hover:underline"
            >
              Sign up
            </Link>
          </p>
        </div>
      </div>

      <GoogleAccountModal
        open={social.mockOpen}
        onClose={social.closeMock}
        onSelect={social.pickMockAccount}
      />
    </>
  );
}
