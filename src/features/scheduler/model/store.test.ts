import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MOCK_DOSES, MOCK_SCHEDULES } from "./mock-schedules";
import type { Schedule } from "./schedule";

const MINE: Schedule = {
  id: "5f0c2d1e-0000-4000-8000-000000000001",
  name: "Panadol 500mg",
  colour: "#EF4444",
  frequency: { kind: "daily" },
  intakes: [{ time: "08:00", quantity: 1, unit: "Tablet" }],
  remindMinutesBefore: 15,
  startDate: "2026-11-06",
};
const MY_DOSE = {
  scheduleId: MINE.id,
  date: "2026-11-06",
  time: "08:00",
  status: "taken" as const,
};
const THEIRS: Schedule = { ...MINE, id: "theirs", name: "Ventolin 100mcg" };

type Medications = Record<string, Schedule[]>;
const server = { medications: {} as Medications, calls: [] as string[] };

function signedInAs(id: string | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (id === null) {
        return Response.json(
          { error: "Not authenticated", signIn: true },
          { status: 401 },
        );
      }
      if (url === "/api/auth/me") {
        return Response.json({
          user: { id, email: `${id}@example.com`, name: id },
        });
      }
      server.calls.push(`${init?.method ?? "GET"} ${url}`);
      const mine = (server.medications[id] ??= []);
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (url === "/api/medications") return Response.json({ schedules: mine });
      if (url === "/api/medications/add") {
        mine.push({ ...body.schedule, id: "srv-1" });
        return Response.json({ id: "srv-1" });
      }
      if (url === "/api/medications/delete") {
        server.medications[id] = mine.filter((m) => m.id !== body.id);
        return Response.json({ ok: true });
      }
      return Response.json({ ok: true });
    }),
  );
}

async function loadModules(mock: boolean) {
  vi.resetModules();
  vi.doMock("@/config/env", () => ({ isMockingEnabled: mock }));
  vi.doUnmock("@/features/scheduler/api/medications-api");
  const store = await import("./store");
  const storage = await import("@/lib/user-storage");
  const auth = await import("@/features/auth/stores/auth-store");
  return { ...store, ...storage, ...auth };
}

const load = (modules: Awaited<ReturnType<typeof loadModules>>) =>
  modules.loadSchedules();

const saved = (key: string) => {
  const raw = localStorage.getItem(key);
  return raw === null ? null : JSON.parse(raw).state;
};

beforeEach(() => {
  localStorage.clear();
  server.medications = {};
  server.calls = [];
  signedInAs("ann");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock("@/config/env");
});

describe("the schedule store", () => {
  it("starts from the sample schedules in mock mode only", async () => {
    const mock = await loadModules(true);
    expect(mock.useScheduleStore.getState()).toMatchObject({
      schedules: MOCK_SCHEDULES,
      doses: MOCK_DOSES,
    });
    await load(mock);
    expect(mock.useScheduleStore.getState().schedules).toEqual(MOCK_SCHEDULES);

    const real = await loadModules(false);
    expect(real.useScheduleStore.getState()).toMatchObject({
      schedules: [],
      doses: [],
    });
  });

  it("loads the user's medications from the server and keeps only the doses here", async () => {
    server.medications.ann = [MINE];
    const modules = await loadModules(false);
    await load(modules);
    expect(modules.useScheduleStore.getState().schedules).toEqual([MINE]);
    modules.useScheduleStore.getState().logDose(MY_DOSE);

    const key = `op_schedules:${modules.userKey("ann")}`;
    expect(saved(key)).toEqual({ doses: [MY_DOSE] });
    expect(localStorage.getItem("op_schedules")).toBeNull();
    expect(Object.keys(localStorage).join()).not.toContain("ann");
    expect(modules.userKey("ann")).toMatch(/^[0-9a-f]{16}$/);
    expect(modules.userKey("ann")).not.toBe(modules.userKey("ben"));
  });

  it("shows each account only its own medications and doses", async () => {
    server.medications = { ann: [MINE], ben: [THEIRS] };
    const modules = await loadModules(false);
    const { useScheduleStore, useAuthStore } = modules;
    await load(modules);
    useScheduleStore.getState().logDose(MY_DOSE);

    signedInAs("ben");
    useAuthStore.getState().setUser({ id: "ben", email: "ben@example.com" });
    expect(useScheduleStore.getState().schedules).toEqual([]);
    expect(useScheduleStore.persist.hasHydrated()).toBe(false);
    await load(modules);
    expect(useScheduleStore.getState()).toMatchObject({
      schedules: [THEIRS],
      doses: [],
    });

    signedInAs("ann");
    await load(modules);
    expect(useScheduleStore.getState()).toMatchObject({
      schedules: [MINE],
      doses: [MY_DOSE],
    });
  });

  it("holds and saves nothing while signed out", async () => {
    server.medications.ann = [MINE];
    const modules = await loadModules(false);
    await load(modules);

    signedInAs(null);
    modules.useAuthStore.getState().clear();
    await load(modules);
    expect(modules.useScheduleStore.getState().schedules).toEqual([]);
    modules.useScheduleStore.getState().logDose(MY_DOSE);
    expect(Object.keys(localStorage)).toEqual([]);
  });

  it("keeps the medications when the session cannot be checked", async () => {
    server.medications.ann = [MINE];
    const modules = await loadModules(false);
    await load(modules);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await load(modules);
    expect(modules.useScheduleStore.getState().schedules).toEqual([MINE]);
  });

  it("sends an ended session to sign in instead of showing no medications", async () => {
    server.medications.ann = [MINE];
    const modules = await loadModules(false);
    const ready = vi.mocked(fetch);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
        String(input) === "/api/medications"
          ? Response.json(
              { error: "Please sign in again.", signIn: true },
              { status: 401 },
            )
          : ready(input, init),
      ),
    );
    const assign = vi.fn();
    vi.stubGlobal("location", {
      ...window.location,
      pathname: "/scheduler",
      search: "?view=day",
      assign,
    });
    void load(modules);
    await vi.waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        "/sign-in?next=%2Fscheduler%3Fview%3Dday",
      ),
    );
    expect(modules.useScheduleStore.persist.hasHydrated()).toBe(false);
  });

  it("keeps loading while the server cannot answer, rather than show none", async () => {
    vi.useFakeTimers();
    try {
      server.medications.ann = [MINE];
      const modules = await loadModules(false);
      const ready = vi.mocked(fetch);
      const answers = [
        () => Promise.reject(new TypeError("Failed to fetch")),
        () => Response.json({ error: "Unavailable" }, { status: 503 }),
      ];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
          String(input) === "/api/medications" && answers.length
            ? answers.shift()!()
            : ready(input, init),
        ),
      );
      const loaded = load(modules);
      await vi.advanceTimersByTimeAsync(600);
      expect(modules.useScheduleStore.persist.hasHydrated()).toBe(false);
      await vi.advanceTimersByTimeAsync(1100);
      await loaded;
      expect(modules.useScheduleStore.persist.hasHydrated()).toBe(true);
      expect(modules.useScheduleStore.getState().schedules).toEqual([MINE]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives the doses an earlier version saved to the first user, once", async () => {
    localStorage.setItem(
      "op_schedules",
      JSON.stringify({
        state: {
          schedules: [...MOCK_SCHEDULES, MINE],
          doses: [...MOCK_DOSES, MY_DOSE],
        },
        version: 0,
      }),
    );
    server.medications.ann = [MINE];
    const modules = await loadModules(false);
    await load(modules);
    expect(modules.useScheduleStore.getState().schedules).toEqual([MINE]);
    expect(modules.useScheduleStore.getState().doses).toEqual([MY_DOSE]);
    expect(localStorage.getItem("op_schedules")).toBeNull();

    signedInAs("ben");
    modules.useAuthStore.getState().setUser({ id: "ben", email: "b@x.com" });
    await load(modules);
    expect(modules.useScheduleStore.getState().doses).toEqual([]);
  });

  it("follows the doses another tab saves", async () => {
    server.medications.ann = [MINE];
    const modules = await loadModules(false);
    const { useScheduleStore, userKey } = modules;
    await load(modules);

    const key = `op_schedules:${userKey("ann")}`;
    const other = JSON.stringify({ state: { doses: [MY_DOSE] }, version: 1 });
    localStorage.setItem(key, other);
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: other }));
    await vi.waitFor(() =>
      expect(useScheduleStore.getState().doses).toEqual([MY_DOSE]),
    );
    expect(useScheduleStore.getState().schedules).toEqual([MINE]);

    const ben = `op_schedules:${userKey("ben")}`;
    window.dispatchEvent(
      new StorageEvent("storage", { key: ben, newValue: "{}" }),
    );
    expect(useScheduleStore.getState().doses).toHaveLength(1);
  });

  it("works for the visit when the browser refuses storage", async () => {
    server.medications.ann = [MINE];
    const blocked = vi
      .spyOn(window, "localStorage", "get")
      .mockImplementation(() => {
        throw new DOMException("blocked", "SecurityError");
      });
    try {
      const modules = await loadModules(false);
      await load(modules);
      modules.useScheduleStore.getState().logDose(MY_DOSE);
      expect(modules.useScheduleStore.getState()).toMatchObject({
        schedules: [MINE],
        doses: [MY_DOSE],
      });
    } finally {
      blocked.mockRestore();
    }
  });

  it("saves, edits and deletes medications through the server", async () => {
    const modules = await loadModules(false);
    await load(modules);
    const added = await modules.saveNewSchedule(MINE);
    expect(added.id).toBe("srv-1");
    expect(modules.useScheduleStore.getState().schedules).toEqual([added]);

    await modules.saveEditedSchedule(
      { ...added, intakes: [{ time: "20:00", quantity: 1, unit: "Tablet" }] },
      "2026-12-15",
    );
    expect(modules.useScheduleStore.getState().schedules[0].startDate).toBe(
      "2026-12-15",
    );
    await modules.saveEditedSchedule(
      {
        ...modules.useScheduleStore.getState().schedules[0],
        name: "Panadol 1g",
      },
      "2026-12-20",
    );
    expect(modules.useScheduleStore.getState().schedules[0]).toMatchObject({
      name: "Panadol 1g",
      startDate: "2026-12-15",
    });

    await modules.deleteSavedSchedule("srv-1");
    expect(modules.useScheduleStore.getState().schedules).toEqual([]);
    expect(server.calls).toEqual([
      "GET /api/medications",
      "POST /api/medications/add",
      "POST /api/medications/update",
      "POST /api/medications/update",
      "POST /api/medications/delete",
    ]);
  });

  it("leaves the store as it was when the server refuses a change", async () => {
    server.medications.ann = [MINE];
    const modules = await loadModules(false);
    await load(modules);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: "Medication not Found" }, { status: 404 }),
      ),
    );
    await expect(modules.deleteSavedSchedule(MINE.id)).rejects.toThrow(
      "Medication not Found",
    );
    expect(modules.useScheduleStore.getState().schedules).toEqual([MINE]);
  });

  it("keeps saved sample data in mock mode", async () => {
    localStorage.setItem(
      "op_schedules",
      JSON.stringify({
        state: { schedules: [...MOCK_SCHEDULES, MINE], doses: MOCK_DOSES },
        version: 0,
      }),
    );
    const mock = await loadModules(true);
    await load(mock);
    expect(mock.useScheduleStore.getState().schedules).toHaveLength(
      MOCK_SCHEDULES.length + 1,
    );
  });

  it("replaces an edited schedule in its place", async () => {
    const modules = await loadModules(false);
    await load(modules);
    const store = modules.useScheduleStore;
    const twice: Schedule = {
      ...MINE,
      intakes: [
        { time: "08:00", quantity: 1, unit: "Tablet" },
        { time: "20:00", quantity: 1, unit: "Tablet" },
      ],
    };
    store.getState().addSchedule(twice);
    store.getState().addSchedule(THEIRS);
    store.getState().logDose(MY_DOSE);
    store.getState().logDose({ ...MY_DOSE, time: "20:00" });
    store.getState().logDose({ ...MY_DOSE, scheduleId: THEIRS.id });

    const edited: Schedule = {
      ...twice,
      name: "Panadol 1g",
      intakes: [{ time: "20:00", quantity: 2, unit: "Tablet" }],
    };
    store.getState().replaceSchedule(edited);
    expect(store.getState().schedules).toEqual([edited, THEIRS]);
    expect(store.getState().doses).toEqual([
      { ...MY_DOSE, time: "20:00" },
      { ...MY_DOSE, scheduleId: THEIRS.id },
    ]);
  });

  it("treats a changed sample as the user's own", async () => {
    const { withoutSampleSchedules } = await loadModules(false);
    const edited = { ...MOCK_SCHEDULES[0], note: "Mine now" };
    expect(
      withoutSampleSchedules({ schedules: [MOCK_SCHEDULES[0], edited] }),
    ).toEqual({ schedules: [edited] });
  });
});
