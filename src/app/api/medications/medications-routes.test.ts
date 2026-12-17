import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import sample from "@/features/scripts/model/__fixtures__/escripts.json";
import { scriptId } from "@/features/scripts/model/from-api";
import type { Schedule } from "@/features/scheduler/model/schedule";
import { ApiError } from "@/lib/api/errors";

const h = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      h.store.has(name) ? { value: h.store.get(name) } : undefined,
    set: (name: string, value: string) => h.store.set(name, value),
    delete: (name: string) => h.store.delete(name),
  }),
}));

type Call = { path: string; method?: string; body?: unknown };
const api = vi.hoisted(() => ({
  calls: [] as Call[],
  routes: {} as Record<string, (call: Call) => unknown>,
}));
vi.mock("@/lib/api/op/client", () => ({
  jwtExpiry: () => 0,
  opRequest: async (
    path: string,
    options: { method?: string; body?: unknown } = {},
  ) => {
    const call = { path, method: options.method, body: options.body };
    api.calls.push(call);
    const route = api.routes[path];
    if (!route) throw new Error(`unexpected call ${path}`);
    return route(call);
  },
}));

import { POST as add } from "./add/route";
import { POST as remove } from "./delete/route";
import { GET as list } from "./route";
import { POST as update } from "./update/route";

const SCRIPT = sample.scripts[3];

const post = (body: unknown) =>
  new Request("http://localhost/api/medications", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const PANADOL: Schedule = {
  id: "local-1",
  name: "Panadol 500mg",
  form: "500mg tablet",
  colour: "#EF4444",
  frequency: { kind: "everyDays", every: 2 },
  intakes: [{ time: "08:00", quantity: 2, unit: "Tablet" }],
  remindMinutesBefore: 15,
  cycle: { takeWeeks: 3, skipWeeks: 1 },
  note: "With food",
  startDate: "2026-12-15",
};

const API_SCHEDULE = {
  frequency: { kind: "every_days", every: 2 },
  intakes: [{ time: "08:00", quantity: 2, unit: "Tablet" }],
  remind_minutes_before: 15,
  cycle: { take_weeks: 3, skip_weeks: 1 },
  start_date: "2026-12-15",
};

beforeEach(() => {
  h.store.clear();
  h.store.set("op_session", "id-1");
  h.store.set("op_uid", "u-1");
  h.store.set("op_device", "dev-1");
  h.store.set(
    "op_user",
    JSON.stringify({ email: "a@b.com", name: "Ann", surname: "Lee" }),
  );
  api.calls = [];
  api.routes = { "/user/v1/escripts/": () => ({ ...sample, uid: "u-1" }) };
});
afterEach(() => vi.restoreAllMocks());

describe("GET /api/medications", () => {
  it("answers the API's medications as the scheduler holds them", async () => {
    api.routes["/user/v1/medications"] = () => ({
      medications: [
        {
          id: 7,
          name: "Panadol 500mg",
          form: "500mg tablet",
          colour: "#ef4444",
          note: "With food",
          patient_name: "Ann Lee",
          schedule: API_SCHEDULE,
          scids: [SCRIPT.prescription_dspid],
          suggested_scids: [],
        },
        {
          id: 8,
          name: "Ventolin",
          form: null,
          colour: "#10B981",
          note: null,
          patient_name: null,
          schedule: {
            ...API_SCHEDULE,
            frequency: { kind: "weekdays", days: [1, 3] },
            cycle: null,
            remind_minutes_before: null,
          },
          scids: [],
          suggested_scids: [],
        },
      ],
    });
    const res = await list();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      schedules: [
        { ...PANADOL, id: "7", scriptId: scriptId(SCRIPT.prescription_dspid) },
        {
          id: "8",
          name: "Ventolin",
          colour: "#10B981",
          frequency: { kind: "weekdays", days: [1, 3] },
          intakes: PANADOL.intakes,
          remindMinutesBefore: null,
          startDate: "2026-12-15",
        },
      ],
    });
  });

  it("asks to sign in without a session", async () => {
    h.store.delete("op_session");
    const res = await list();
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ signIn: true });
    expect(api.calls).toEqual([]);
  });
});

describe("POST /api/medications/add", () => {
  it("saves the schedule in the API's form and answers its id", async () => {
    api.routes["/user/v1/medication/add"] = () => ({ id: 12 });
    const res = await add(post({ schedule: PANADOL }));
    expect(await res.json()).toEqual({ id: "12" });
    expect(api.calls.at(-1)).toMatchObject({
      method: "POST",
      body: {
        name: "Panadol 500mg",
        form: "500mg tablet",
        colour: "#EF4444",
        note: "With food",
        schedule: API_SCHEDULE,
      },
    });
  });

  it("links a medication added from a script by the script's token", async () => {
    api.routes["/user/v1/medication/add"] = () => ({ id: 13 });
    await add(
      post({
        schedule: { ...PANADOL, scriptId: scriptId(SCRIPT.prescription_dspid) },
      }),
    );
    expect(api.calls.at(-1)?.body).toMatchObject({
      scid: SCRIPT.prescription_dspid,
    });
  });

  it("refuses a script the user does not have", async () => {
    const res = await add(
      post({ schedule: { ...PANADOL, scriptId: "0000000000000000" } }),
    );
    expect(res.status).toBe(404);
    expect(api.calls.map((c) => c.path)).toEqual(["/user/v1/escripts/"]);
  });

  it("refuses an invalid schedule without calling the API", async () => {
    const res = await add(
      post({ schedule: { ...PANADOL, intakes: [{ time: "8am" }] } }),
    );
    expect(res.status).toBe(400);
    expect(api.calls).toEqual([]);
  });
});

describe("POST /api/medications/update and /delete", () => {
  it("saves an edit from the user's today", async () => {
    api.routes["/user/v1/medication/update"] = () => ({ detail: "ok" });
    const res = await update(
      post({ schedule: { ...PANADOL, id: "7" }, today: "2026-12-20" }),
    );
    expect(await res.json()).toEqual({ ok: true });
    expect(api.calls.at(-1)?.body).toMatchObject({
      id: 7,
      from_date: "2026-12-20",
      schedule: API_SCHEDULE,
    });
  });

  it("deletes by id and passes the API's not found on", async () => {
    api.routes["/user/v1/medication/delete"] = () => {
      throw new ApiError({
        status: 404,
        message: "Medication not Found",
        code: "http_404",
      });
    };
    const res = await remove(post({ id: "7" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "Medication not Found" });
    expect(api.calls.at(-1)?.body).toEqual({ id: 7 });
  });
});
