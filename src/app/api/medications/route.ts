import { NextResponse } from "next/server";

import { toSchedule } from "@/features/scheduler/model/from-api";
import { fetchMedications } from "@/lib/api/op/medications";
import { scriptId } from "@/lib/api/op/script-id";
import { getSession } from "@/lib/auth/session";

import { respondError } from "../scripts/handler";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in again.", signIn: true },
      { status: 401 },
    );
  }
  try {
    const medications = await fetchMedications(session);
    return NextResponse.json({
      schedules: medications.map((m) => toSchedule(m, scriptId)),
    });
  } catch (error) {
    return respondError(error);
  }
}
