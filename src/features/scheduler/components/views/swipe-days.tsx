"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

import { addDays, type View } from "./calendar";
import { schedulerHref } from "./links";

const DRAG_PX = 6;
const SETTLE_MS = 180;
const WHEEL_LAND_MS = SETTLE_MS + 40;
const WHEEL_PX_PER_DAY = 100;

type Shift = { date: string; px: number; settling: boolean };

export function SwipeDays({
  date,
  view,
  days,
  gap,
  className,
  children,
}: {
  date: string;
  view: View;
  days: number;
  gap: number;
  className?: string;
  children: (center: string, current: boolean) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);

  const [shown, setShown] = useState(date);
  const [given, setGiven] = useState(date);
  const [shift, setShift] = useState<Shift>({
    date,
    px: 0,
    settling: false,
  });
  if (given !== date) {
    setGiven(date);
    if (date !== shown) {
      setShown(date);
      setShift({ date, px: 0, settling: false });
    }
  }
  const px = shift.date === shown ? shift.px : 0;
  const settling = shift.date === shown && shift.settling;

  const current = useRef(shown);
  const pending = useRef<{ next: string; timer: number } | null>(null);
  const press = useRef<{
    x: number;
    y: number;
    id: number;
    dragging: boolean;
  } | null>(null);
  const swallowClick = useRef(false);

  const step = () => {
    const width = row.current?.offsetWidth ?? 0;
    return width > 0 ? (width + gap) / days : 48;
  };
  const clamp = (value: number) => {
    const limit = step() * days;
    return Math.max(-limit, Math.min(limit, value));
  };

  function commit() {
    const p = pending.current;
    if (!p) return;
    window.clearTimeout(p.timer);
    pending.current = null;
    current.current = p.next;
    setShown(p.next);
    setShift({ date: p.next, px: 0, settling: false });
    window.history.replaceState(null, "", schedulerHref(view, p.next));
  }

  function settle(from: number) {
    const base = current.current;
    const size = step();
    const moved = Math.max(-days, Math.min(days, Math.round(-from / size)));
    setShift({ date: base, px: -moved * size, settling: true });
    if (moved === 0) return;
    pending.current = {
      next: addDays(base, moved),
      timer: window.setTimeout(commit, SETTLE_MS),
    };
  }

  function glide(moved: number) {
    setShift({ date: current.current, px: -moved * step(), settling: true });
  }

  function land(moved: number) {
    if (moved === 0) {
      setShift({ date: current.current, px: 0, settling: true });
      return;
    }
    pending.current = { next: addDays(current.current, moved), timer: 0 };
    commit();
  }

  function follow(value: number) {
    setShift({ date: current.current, px: clamp(value), settling: false });
  }

  const latest = useRef({ commit, glide, land, days });
  useEffect(() => {
    latest.current = { commit, glide, land, days };
  });
  useEffect(() => {
    current.current = shown;
  }, [shown]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let total = 0;
    let idle: number | undefined;
    const onWheel = (event: WheelEvent) => {
      const unit = event.deltaMode === 1 ? 16 : 1;
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      if (idle === undefined) latest.current.commit();
      total += delta * unit;
      const { days: most } = latest.current;
      const moved =
        total === 0
          ? 0
          : Math.sign(total) *
            Math.min(
              most,
              Math.max(1, Math.round(Math.abs(total) / WHEEL_PX_PER_DAY)),
            );
      latest.current.glide(moved);
      window.clearTimeout(idle);
      idle = window.setTimeout(() => {
        latest.current.land(moved);
        total = 0;
        idle = undefined;
      }, WHEEL_LAND_MS);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.clearTimeout(idle);
    };
  }, []);
  useEffect(
    () => () => {
      if (pending.current) window.clearTimeout(pending.current.timer);
    },
    [],
  );

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (press.current || event.isPrimary === false || event.button !== 0)
      return;
    swallowClick.current = false;
    commit();
    press.current = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      dragging: false,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    if (!p.dragging) {
      if (Math.abs(dy) > DRAG_PX && Math.abs(dy) >= Math.abs(dx)) {
        press.current = null;
        return;
      }
      if (Math.abs(dx) <= DRAG_PX) return;
      p.dragging = true;
      swallowClick.current = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    follow(dx);
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    press.current = null;
    if (!p.dragging) return;
    settle(clamp(event.clientX - p.x));
    window.setTimeout(() => {
      swallowClick.current = false;
    }, 0);
  }

  return (
    <div
      ref={box}
      className={cn(
        "relative cursor-grab touch-pan-y touch-pinch-zoom overflow-hidden select-none active:cursor-grabbing",
        className,
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
      onClickCapture={(event) => {
        if (!swallowClick.current) return;
        swallowClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onDragStart={(event) => event.preventDefault()}
    >
      <div
        className={cn(
          "relative h-full",
          settling && "transition-transform duration-[180ms] ease-out",
        )}
        style={px ? { transform: `translateX(${px}px)` } : undefined}
      >
        <div ref={row} className="h-full">
          {children(shown, true)}
        </div>
        <div
          aria-hidden
          inert
          className="absolute inset-y-0 w-full"
          style={{ right: `calc(100% + ${gap}px)` }}
        >
          {children(addDays(shown, -days), false)}
        </div>
        <div
          aria-hidden
          inert
          className="absolute inset-y-0 w-full"
          style={{ left: `calc(100% + ${gap}px)` }}
        >
          {children(addDays(shown, days), false)}
        </div>
      </div>
    </div>
  );
}
