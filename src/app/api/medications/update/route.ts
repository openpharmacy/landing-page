import { z } from "zod";

import { toApiInput } from "@/features/scheduler/model/from-api";
import { updateMedication } from "@/lib/api/op/medications";

import { scriptsRoute } from "../../scripts/handler";
import { daySchema, scheduleSchema } from "../schema";

const bodySchema = z.object({ schedule: scheduleSchema, today: daySchema });

export function POST(request: Request) {
  return scriptsRoute(request, bodySchema, (session, { schedule, today }) =>
    updateMedication(session, {
      ...toApiInput(schedule),
      id: Number(schedule.id),
      from_date: today,
    }).then(() => undefined),
  );
}
