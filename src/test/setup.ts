import "./animation-event";
import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

const realFetch = globalThis.fetch;
beforeEach(() => {
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    String(input) === "/api/auth/me"
      ? Promise.resolve(
          Response.json({ error: "Not authenticated" }, { status: 401 }),
        )
      : realFetch(input, init),
  );
});

afterEach(() => {
  cleanup();
});

vi.mock("@/features/scheduler/api/medications-api", () => ({
  fetchSchedules: async () =>
    (
      await import("@/features/scheduler/model/store")
    ).useScheduleStore.getState().schedules,
  addSchedule: async (schedule: { id: string }) => schedule.id,
  updateSchedule: async () => ({}),
  deleteSchedule: async () => ({}),
}));
