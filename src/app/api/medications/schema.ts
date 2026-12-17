import { z } from "zod";

import {
  DOSE_UNITS,
  MEDICATION_COLOURS,
} from "@/features/scheduler/model/schedule";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date");

export const scheduleSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Medication name is required").max(100),
  form: z.string().max(100).optional(),
  scriptId: z.string().min(1).optional(),
  colour: z.enum(MEDICATION_COLOURS),
  frequency: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("daily") }),
    z.object({
      kind: z.literal("weekdays"),
      days: z.array(z.number().int().min(0).max(6)).min(1),
    }),
    z.object({ kind: z.literal("everyDays"), every: z.number().int() }),
    z.object({ kind: z.literal("everyWeeks"), every: z.number().int() }),
  ]),
  intakes: z
    .array(
      z.object({
        time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        quantity: z.number().int().min(1).max(99),
        unit: z.enum(DOSE_UNITS),
      }),
    )
    .min(1)
    .max(10),
  remindMinutesBefore: z.number().int().nullable(),
  cycle: z
    .object({ takeWeeks: z.number().int(), skipWeeks: z.number().int() })
    .optional(),
  note: z.string().max(500).optional(),
  startDate: day,
});

export const daySchema = day;
