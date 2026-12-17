"use client";

import { cn } from "@/lib/utils";

import { nameInitials, type MedicationScript } from "../model/script";

export type Notice = { text: string; error?: boolean };

export function NoticeLine({ notice }: { notice: Notice }) {
  return (
    <p
      role={notice.error ? "alert" : "status"}
      className={cn(
        "text-caption-12",
        notice.error ? "text-error-500" : "text-[#219a55]",
      )}
    >
      {notice.text}
    </p>
  );
}

export function shareMessage(
  script: Pick<MedicationScript, "name" | "token" | "patient">,
): string {
  return [
    `Patient: ${nameInitials(script.patient)}`,
    `Medication: ${script.name}`,
    `Token URL: https://ausscripts.erx.com.au/scripts/${encodeURIComponent(script.token)}`,
    "Stay healthy, OpenPharmacy.",
  ].join("\n\n");
}

export async function shareScript(
  script: Pick<MedicationScript, "name" | "token" | "patient">,
): Promise<Notice | null> {
  const text = shareMessage(script);
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: script.name, text });
      return null;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return null;
      }
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return { text: "Message copied" };
  } catch {
    return { text: "Could not copy the message", error: true };
  }
}
