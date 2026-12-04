"use client";

import { Info } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

export const EXPIRY_DISCLAIMER = [
  "Expiry date estimated by OpenPharmacy.",
  "Actual validity may differ because Australian states and territories have different dispensing rules, and the information we receive may be incomplete.",
  "Please confirm with your healthcare provider or pharmacist if you are unsure.",
];

const GAP = 8;
const EDGE = 16;
const HOVER_OPEN = 100;
const HOVER_CLOSE = 150;

type Mode = "hover" | "focus" | "pin";

export function ExpiryInfo({ className }: { className?: string }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const open = mode !== null;
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pressed = useRef(false);

  const later = useCallback((ms: number, next: Mode | null) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => setMode((current) => (current === "pin" ? current : next)),
      ms,
    );
  }, []);
  const close = useCallback(() => {
    clearTimeout(timer.current);
    setMode(null);
  }, []);

  const place = useCallback(() => {
    const el = panel.current;
    const anchor = button.current;
    if (!el || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const viewWidth = document.documentElement.clientWidth;
    const below =
      rect.bottom + GAP + height <= window.innerHeight - EDGE ||
      rect.top - GAP - height < EDGE;
    const centre = rect.left + rect.width / 2;
    const left = Math.min(
      Math.max(centre - width / 2, EDGE),
      viewWidth - EDGE - width,
    );
    const arrow = Math.min(Math.max(centre - left, 16), width - 16);
    el.style.left = `${left}px`;
    el.style.top = `${below ? rect.bottom + GAP : rect.top - GAP - height}px`;
    el.style.setProperty("--arrow-x", `${arrow}px`);
    el.style.transformOrigin = `${arrow}px ${below ? 0 : height}px`;
    el.dataset.side = below ? "bottom" : "top";
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: globalThis.PointerEvent) {
      const target = event.target as Node;
      if (
        !button.current?.contains(target) &&
        !panel.current?.contains(target)
      ) {
        close();
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, close, place]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const isMouse = (event: PointerEvent) => event.pointerType === "mouse";

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label="About this expiry date"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-describedby={open ? panelId : undefined}
        onPointerEnter={(event) => {
          if (!isMouse(event)) return;
          clearTimeout(timer.current);
          if (!mode) later(HOVER_OPEN, "hover");
        }}
        onPointerLeave={(event) => {
          if (isMouse(event)) later(HOVER_CLOSE, null);
        }}
        onPointerDown={() => {
          pressed.current = true;
        }}
        onFocus={() => {
          if (!pressed.current && !mode) setMode("focus");
          pressed.current = false;
        }}
        onBlur={(event) => {
          const next = event.relatedTarget as Node | null;
          if (next && !panel.current?.contains(next)) close();
        }}
        onClick={(event) => {
          event.stopPropagation();
          pressed.current = false;
          clearTimeout(timer.current);
          setMode((current) => (current === "pin" ? null : "pin"));
        }}
        className={cn(
          "-m-1 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-secondary-300 transition-colors outline-none hover:text-info-500 focus-visible:ring-2 focus-visible:ring-info-500/50 aria-expanded:text-info-500",
          className,
        )}
      >
        <Info aria-hidden className="size-3.5" strokeWidth={2.25} />
      </button>

      {open &&
        createPortal(
          <div
            ref={(el) => {
              panel.current = el;
              place();
            }}
            id={panelId}
            role="tooltip"
            onClick={(event) => event.stopPropagation()}
            onPointerEnter={(event) => {
              if (isMouse(event)) clearTimeout(timer.current);
            }}
            onPointerLeave={(event) => {
              if (isMouse(event)) later(HOVER_CLOSE, null);
            }}
            className="group fixed top-0 left-0 z-50 flex w-[min(288px,calc(100vw-32px))] flex-col gap-2 rounded-card border border-neutral-300 bg-white p-4 text-left text-body-14 text-secondary-500 shadow-card motion-safe:animate-tip-in"
          >
            <span
              aria-hidden
              className="absolute top-0 left-(--arrow-x) size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-t border-l border-neutral-300 bg-white group-data-[side=top]:top-full group-data-[side=top]:border-t-0 group-data-[side=top]:border-r group-data-[side=top]:border-b group-data-[side=top]:border-l-0"
            />
            {EXPIRY_DISCLAIMER.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
