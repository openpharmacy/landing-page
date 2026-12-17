import { z } from "zod";

import { toApiInput } from "@/features/scheduler/model/from-api";
import { addMedication } from "@/lib/api/op/medications";

import { findScript, scriptsRoute } from "../../scripts/handler";
import { scheduleSchema } from "../schema";

const bodySchema = z.object({ schedule: scheduleSchema });

export function POST(request: Request) {
  return scriptsRoute(request, bodySchema, async (session, { schedule }) => {
    const scid = schedule.scriptId
      ? (await findScript(session, schedule.scriptId)).prescription_dspid
      : undefined;
    const { id } = await addMedication(session, {
      ...toApiInput(schedule),
      ...(scid && { scid }),
    });
    return { id: String(id) };
  });
}
