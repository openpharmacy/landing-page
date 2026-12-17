import { ApiError } from "@/lib/api/errors";

import type { Schedule } from "../model/schedule";

const UNAVAILABLE = "The service is not available right now. Please try again.";

export function goToSignIn() {
  const here = `${window.location.pathname}${window.location.search}`;
  window.location.assign(`/sign-in?next=${encodeURIComponent(here)}`);
}

async function medicationsRequest<T>(
  path: string,
  body?: unknown,
  { signIn = true }: { signIn?: boolean } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/medications${path}`, {
      cache: "no-store",
      ...(body !== undefined && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new ApiError({ message: UNAVAILABLE, status: 0, code: "network" });
  }
  const data: unknown = await res.json().catch(() => null);
  if (
    signIn &&
    res.status === 401 &&
    (data as { signIn?: boolean } | null)?.signIn
  )
    goToSignIn();
  if (!res.ok) {
    const error =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : UNAVAILABLE;
    throw new ApiError({
      message: error,
      status: res.status,
      code: `http_${res.status}`,
    });
  }
  return data as T;
}

export const fetchSchedules = () =>
  medicationsRequest<{ schedules: Schedule[] }>("", undefined, {
    signIn: false,
  }).then((d) => d.schedules);

export const addSchedule = (schedule: Schedule) =>
  medicationsRequest<{ id: string }>("/add", { schedule }).then((d) => d.id);

export const updateSchedule = (schedule: Schedule, today: string) =>
  medicationsRequest("/update", { schedule, today });

export const deleteSchedule = (id: string) =>
  medicationsRequest("/delete", { id });
