"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useAuthActions } from "@/features/auth/hooks/use-auth-actions";

import { ConfirmModal } from "./confirm-modal";

const OFFLINE =
  "Could not reach OpenPharmacy, so you are still signed in. Check your connection and try again.";

export function LogoutButton() {
  const router = useRouter();
  const { signOut } = useAuthActions();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setBusy(true);
    setError(null);
    const result = await signOut();
    if (result === "unreachable") {
      setBusy(false);
      setError(OFFLINE);
      return;
    }
    if (result === "failed") {
      window.location.assign("/api/auth/expired?next=/");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="flex h-[93px] w-full items-center gap-4 border-t border-[#e5e7eb] px-5 text-left transition-colors hover:bg-error-500/5"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-card bg-error-500/10">
          <LogOut className="size-6 text-error-500" strokeWidth={1.5} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="h-7 text-subtitle-18-bold text-error-500">
            Log Out
          </span>
          <span className="text-body-14 text-text-muted">
            Sign out of your account
          </span>
        </span>
      </button>
      {open && (
        <ConfirmModal
          title={"Are you sure you want to log\u00a0out?"}
          confirmLabel="Log Out"
          busy={busy}
          error={error}
          onConfirm={logout}
          onClose={() => {
            if (busy) return;
            setOpen(false);
            setError(null);
          }}
        />
      )}
    </>
  );
}
