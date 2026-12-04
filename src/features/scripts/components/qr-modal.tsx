"use client";

import { useEffect } from "react";

import { Icon } from "@/components/ui/icon";

import type { QrCode } from "../model/qr";

const QUIET_ZONE = 4;

export function QrModal({
  name,
  token,
  qr,
  onClose,
}: {
  name: string;
  token: string;
  qr: QrCode;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const side = qr.size + QUIET_ZONE * 2;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center lg:items-center lg:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="QR Code for Digital Prescription"
    >
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 cursor-default bg-scrim motion-safe:animate-page-fade lg:bg-black/60"
        onClick={(event) => {
          if (event.detail <= 1) onClose();
        }}
      />

      <div className="relative flex max-h-dvh w-full flex-col items-center gap-6 overflow-y-auto rounded-t-card bg-white px-[23px] pt-14 pb-[35px] max-lg:motion-safe:animate-sheet-in lg:max-h-full lg:max-w-[448px] lg:rounded-card lg:px-6 lg:pt-12 lg:pb-9 lg:motion-safe:animate-dialog-in">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          autoFocus
          className="absolute top-4 right-6 flex transition-opacity hover:opacity-70 lg:top-6 lg:right-[30px]"
        >
          <Icon src="/icons/scripts/close.svg" size={24} />
        </button>

        <div className="flex flex-col gap-1 text-center">
          <h2 className="text-title-20 text-neutral-900">{name}</h2>
          <p className="text-body-14 text-secondary-300">
            QR Code for Digital Prescription
          </p>
        </div>

        <div className="flex w-full max-w-[320px] flex-col items-center gap-4 motion-safe:animate-pop-content">
          <div className="w-full overflow-hidden rounded-card bg-white shadow-[0_0_0_6px_rgb(38_157_249/0.15)]">
            <svg
              role="img"
              aria-label="Digital prescription QR code"
              viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${side} ${side}`}
              shapeRendering="crispEdges"
              className="block aspect-square w-full"
            >
              <rect
                x={-QUIET_ZONE}
                y={-QUIET_ZONE}
                width={side}
                height={side}
                className="fill-white"
              />
              <path d={qr.path} className="fill-black" />
            </svg>
          </div>
          <p className="text-center text-body-16-bold break-all text-secondary-500">
            Token: {token}
          </p>
        </div>
      </div>
    </div>
  );
}
