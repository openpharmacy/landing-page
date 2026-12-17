"use client";

import Link from "next/link";
import { useRef, useSyncExternalStore, type ComponentProps } from "react";

import { goBack } from "@/lib/navigation/go-back";

type Props = Omit<
  ComponentProps<typeof Link>,
  "href" | "onClick" | "onNavigate" | "replace"
> & { href: string };

export function GoBackLink({ href, ...props }: Props) {
  const pressedAt = useRef<Point>({ x: 0, y: 0 });
  const replace = useSyncExternalStore(noChanges, listsHistory, () => false);
  return (
    <Link
      {...props}
      href={href}
      replace={replace}
      onClick={(event) => {
        if (event.detail > 1) event.preventDefault();
        pressedAt.current = { x: event.clientX, y: event.clientY };
      }}
      onNavigate={(event) => {
        ignoreRestOfDoubleClick(pressedAt.current);
        if (goBack()) event.preventDefault();
      }}
    />
  );
}

const noChanges = () => () => {};

const listsHistory = () => !!(window as { navigation?: unknown }).navigation;

type Point = { x: number; y: number };

const DOUBLE_TAP_MS = 500;
const DOUBLE_TAP_SLOP = 48;

function ignoreRestOfDoubleClick(at: Point) {
  const start = performance.now();
  const drop = (event: MouseEvent) => {
    const secondTap =
      (event as PointerEvent).pointerType === "touch" &&
      performance.now() - start < DOUBLE_TAP_MS &&
      Math.abs(event.clientX - at.x) <= DOUBLE_TAP_SLOP &&
      Math.abs(event.clientY - at.y) <= DOUBLE_TAP_SLOP;
    if (event.detail > 1 || secondTap) {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else {
      stop();
    }
  };
  const stop = () => {
    window.removeEventListener("click", drop, true);
    clearTimeout(timer);
  };
  window.addEventListener("click", drop, true);
  const timer = setTimeout(stop, 2000);
}
