"use client";

import { useEffect } from "react";

import { clearLocalSession } from "@/lib/auth/mock-session";
import { localStore } from "@/lib/browser-storage";

import { withNext } from "../model/next-path";

export const LAST_ACTIVITY_KEY = "op_last_activity";

const RECORD_EVERY_MS = 5_000;
const PING_EVERY_MS = 60_000;
const CHECK_EVERY_MS = 60_000;

const ACTIVITY = [
  "pointerdown",
  "keydown",
  "wheel",
  "scroll",
  "touchstart",
  "popstate",
] as const;

export function IdleSignOut({ minutes }: { minutes: number }) {
  useEffect(() => {
    const limit = minutes * 60_000;
    const pingEvery = Math.min(PING_EVERY_MS, limit / 2);
    const storage = localStore();
    let last = Date.now();
    let lastPing = last;
    let checkTimer: ReturnType<typeof setTimeout> | undefined;
    let pingTimer: ReturnType<typeof setTimeout> | undefined;
    let ended = false;

    const stored = () => Number(storage.getItem(LAST_ACTIVITY_KEY)) || 0;

    function record() {
      const now = Date.now();
      if (ended || now - last < RECORD_EVERY_MS) return;
      if (!check()) return;
      last = now;
      storage.setItem(LAST_ACTIVITY_KEY, String(now));
      pingTimer ??= setTimeout(ping, Math.max(0, lastPing + pingEvery - now));
    }

    async function ping() {
      pingTimer = undefined;
      lastPing = Date.now();
      const res = await fetch("/api/auth/activity", { method: "POST" }).catch(
        () => null,
      );
      if (res?.status === 401) end();
    }

    function check() {
      clearTimeout(checkTimer);
      if (ended) return false;
      last = Math.max(last, stored());
      const left = limit - (Date.now() - last);
      if (left <= 0) {
        end("idle");
        return false;
      }
      checkTimer = setTimeout(check, Math.min(left, CHECK_EVERY_MS));
      return true;
    }

    function end(reason?: "idle") {
      if (ended) return;
      ended = true;
      stop();
      leave(reason);
    }

    function onVisible() {
      if (document.visibilityState === "visible") record();
    }

    function onStorage(event: StorageEvent) {
      if (event.key === LAST_ACTIVITY_KEY) {
        last = Math.max(last, Number(event.newValue) || 0);
      }
    }

    const options = { capture: true, passive: true };
    function stop() {
      clearTimeout(checkTimer);
      clearTimeout(pingTimer);
      for (const type of ACTIVITY) {
        window.removeEventListener(type, record, options);
      }
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.removeEventListener("focus", check);
      window.removeEventListener("storage", onStorage);
    }

    storage.setItem(LAST_ACTIVITY_KEY, String(last));
    check();
    for (const type of ACTIVITY) {
      window.addEventListener(type, record, options);
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    window.addEventListener("focus", check);
    window.addEventListener("storage", onStorage);
    return () => {
      ended = true;
      stop();
    };
  }, [minutes]);

  return null;
}

function leave(reason?: "idle") {
  const here = window.location.pathname + window.location.search;
  clearLocalSession();
  window.location.replace(
    withNext(
      reason ? `/api/auth/expired?reason=${reason}` : "/api/auth/expired",
      here,
    ),
  );
}
