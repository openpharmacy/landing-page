"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";

import { isMockingEnabled } from "@/config/env";
import { useAuthStore } from "@/features/auth/stores/auth-store";
import { ApiError } from "@/lib/api/errors";
import { userStorage } from "@/lib/user-storage";

import * as api from "../api/medications-api";
import { MOCK_DOSES, MOCK_SCHEDULES } from "./mock-schedules";
import type { Dose, Schedule } from "./schedule";

type ScheduleData = { schedules: Schedule[]; doses: Dose[] };

type ScheduleState = ScheduleData & {
  addSchedule: (schedule: Schedule) => void;
  replaceSchedule: (schedule: Schedule) => void;
  removeSchedule: (id: string) => void;
  logDose: (dose: Dose) => void;
};

const sameIntake = (a: Dose, b: Dose) =>
  a.scheduleId === b.scheduleId && a.date === b.date && a.time === b.time;

export function initialSchedules(mock: boolean): ScheduleData {
  return mock
    ? { schedules: MOCK_SCHEDULES, doses: MOCK_DOSES }
    : { schedules: [], doses: [] };
}

const isSample = (samples: unknown[], item: unknown) =>
  samples.some((sample) => JSON.stringify(sample) === JSON.stringify(item));

export function withoutSampleSchedules<T extends Partial<ScheduleData>>(
  saved: T,
): T {
  const out = { ...saved };
  if (saved.schedules) {
    out.schedules = saved.schedules.filter((s) => !isSample(MOCK_SCHEDULES, s));
  }
  if (saved.doses) {
    out.doses = saved.doses.filter((d) => !isSample(MOCK_DOSES, d));
  }
  return out;
}

const storage = userStorage("op_schedules", () =>
  initialSchedules(isMockingEnabled),
);

async function serverSchedules(): Promise<Schedule[] | null> {
  for (let wait = 500; ; wait = Math.min(wait * 2, 60_000)) {
    try {
      return await api.fetchSchedules();
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status >= 400 &&
        error.status < 500
      ) {
        if (
          error.status === 401 &&
          useAuthStore.getState().status !== "unauthenticated"
        ) {
          api.goToSignIn();
          return new Promise<never>(() => {});
        }
        return null;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

function withServerSchedules(
  local: PersistStorage<unknown>,
): PersistStorage<unknown> {
  return {
    getItem: async (name) => {
      const saved = await local.getItem(name);
      const schedules = await serverSchedules();
      if (!schedules) return saved;
      return {
        version: saved?.version ?? 1,
        state: { ...(saved?.state as Partial<ScheduleData>), schedules },
      };
    },
    setItem: (name, value) => local.setItem(name, value),
    removeItem: (name) => local.removeItem(name),
  };
}

export const useScheduleStore = create<ScheduleState>()(
  persist(
    (set) => ({
      ...initialSchedules(isMockingEnabled),
      addSchedule: (schedule) =>
        set((state) => ({ schedules: [...state.schedules, schedule] })),
      replaceSchedule: (schedule) =>
        set((state) => ({
          schedules: state.schedules.map((s) =>
            s.id === schedule.id ? schedule : s,
          ),
          doses: state.doses.filter(
            (d) =>
              d.scheduleId !== schedule.id ||
              schedule.intakes.some((intake) => intake.time === d.time),
          ),
        })),
      removeSchedule: (id) =>
        set((state) => ({
          schedules: state.schedules.filter((s) => s.id !== id),
          doses: state.doses.filter((d) => d.scheduleId !== id),
        })),
      logDose: (dose) =>
        set((state) => ({
          doses: [...state.doses.filter((d) => !sameIntake(d, dose)), dose],
        })),
    }),
    {
      ...storage.options,
      ...(!isMockingEnabled && {
        storage: withServerSchedules(storage.options.storage!),
        partialize: (state: ScheduleState) => ({ doses: state.doses }),
      }),
      skipHydration: true,
      version: 1,
      migrate: (saved) => {
        const state = saved as ScheduleState;
        return isMockingEnabled ? state : withoutSampleSchedules(state);
      },
    },
  ),
);
storage.connect(useScheduleStore);

export const loadSchedules = storage.load;

export function useRehydrateSchedules(enabled = true) {
  useEffect(() => {
    if (enabled) void loadSchedules();
  }, [enabled]);
}

const sameSchedule = (a: Schedule, b: Schedule) =>
  JSON.stringify([a.frequency, a.intakes, a.remindMinutesBefore, a.cycle]) ===
  JSON.stringify([b.frequency, b.intakes, b.remindMinutesBefore, b.cycle]);

export async function saveNewSchedule(schedule: Schedule): Promise<Schedule> {
  const saved = isMockingEnabled
    ? schedule
    : { ...schedule, id: await api.addSchedule(schedule) };
  useScheduleStore.getState().addSchedule(saved);
  return saved;
}

export async function saveEditedSchedule(schedule: Schedule, today: string) {
  if (!isMockingEnabled) await api.updateSchedule(schedule, today);
  const before = useScheduleStore
    .getState()
    .schedules.find((s) => s.id === schedule.id);
  const restarts =
    !isMockingEnabled &&
    before !== undefined &&
    !sameSchedule(before, schedule) &&
    before.startDate < today;
  useScheduleStore.getState().replaceSchedule(
    restarts
      ? {
          ...schedule,
          startDate: schedule.startDate < today ? today : schedule.startDate,
        }
      : schedule,
  );
}

export async function deleteSavedSchedule(id: string) {
  if (!isMockingEnabled) await api.deleteSchedule(id);
  useScheduleStore.getState().removeSchedule(id);
}
