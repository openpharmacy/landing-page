import "server-only";

import { isMockingEnabled } from "@/config/env";
import type { Session } from "@/lib/auth/session";

import { opRequest } from "./client";

export type ApiFrequency =
  | { kind: "daily" }
  | { kind: "weekdays"; days: number[] }
  | { kind: "every_days"; every: number }
  | { kind: "every_weeks"; every: number };

export type ApiSchedule = {
  frequency: ApiFrequency;
  intakes: { time: string; quantity: number; unit: string }[];
  remind_minutes_before: number | null;
  cycle: { take_weeks: number; skip_weeks: number } | null;
  start_date: string;
};

export type ApiMedication = {
  id: number;
  name: string;
  form: string | null;
  colour: string;
  note: string | null;
  patient_name: string | null;
  schedule: ApiSchedule;
  scids: string[];
  suggested_scids: string[];
};

export type ApiMedicationInput = {
  name: string;
  form?: string | null;
  colour: string;
  note?: string | null;
  schedule: ApiSchedule;
};

type Message = { detail?: string };

const userOf = (session: Session) => ({
  user: { uid: session.uid, idToken: session.idToken },
  deviceId: session.deviceId,
});

const post = (session: Session, body: unknown) => ({
  method: "POST" as const,
  body,
  ...userOf(session),
});

let mockId = 1;

export async function fetchMedications(
  session: Session,
): Promise<ApiMedication[]> {
  if (isMockingEnabled) return [];
  const data = await opRequest<{ medications?: ApiMedication[] }>(
    "/user/v1/medications",
    userOf(session),
  );
  return data.medications ?? [];
}

export function addMedication(
  session: Session,
  input: ApiMedicationInput & { scid?: string },
): Promise<{ id: number }> {
  if (isMockingEnabled) return Promise.resolve({ id: mockId++ });
  return opRequest("/user/v1/medication/add", post(session, input));
}

export function updateMedication(
  session: Session,
  input: ApiMedicationInput & { id: number; from_date: string },
): Promise<Message> {
  if (isMockingEnabled) return Promise.resolve({});
  return opRequest("/user/v1/medication/update", post(session, input));
}

export function deleteMedication(
  session: Session,
  id: number,
): Promise<Message> {
  if (isMockingEnabled) return Promise.resolve({});
  return opRequest("/user/v1/medication/delete", post(session, { id }));
}
