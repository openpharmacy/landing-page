import type {
  ApiFrequency,
  ApiMedication,
  ApiMedicationInput,
} from "@/lib/api/op/medications";

import {
  DOSE_UNITS,
  MEDICATION_COLOURS,
  type DoseUnit,
  type Frequency,
  type MedicationColour,
  type Schedule,
} from "./schedule";

function toFrequency(api: ApiFrequency): Frequency {
  switch (api.kind) {
    case "weekdays":
      return { kind: "weekdays", days: api.days };
    case "every_days":
      return { kind: "everyDays", every: api.every };
    case "every_weeks":
      return { kind: "everyWeeks", every: api.every };
    default:
      return { kind: "daily" };
  }
}

function toApiFrequency(frequency: Frequency): ApiFrequency {
  switch (frequency.kind) {
    case "weekdays":
      return { kind: "weekdays", days: frequency.days };
    case "everyDays":
      return { kind: "every_days", every: frequency.every };
    case "everyWeeks":
      return { kind: "every_weeks", every: frequency.every };
    default:
      return { kind: "daily" };
  }
}

const colourOf = (value: string): MedicationColour =>
  MEDICATION_COLOURS.find((c) => c === value.toUpperCase()) ??
  MEDICATION_COLOURS[0];

const unitOf = (value: string): DoseUnit =>
  DOSE_UNITS.find((u) => u === value) ?? "Tablet";

export function toSchedule(
  api: ApiMedication,
  scriptIdOf: (scid: string) => string,
): Schedule {
  const { schedule } = api;
  return {
    id: String(api.id),
    name: api.name,
    ...(api.form && { form: api.form }),
    ...(api.scids[0] && { scriptId: scriptIdOf(api.scids[0]) }),
    colour: colourOf(api.colour),
    frequency: toFrequency(schedule.frequency),
    intakes: schedule.intakes.map((intake) => ({
      time: intake.time,
      quantity: intake.quantity,
      unit: unitOf(intake.unit),
    })),
    remindMinutesBefore: schedule.remind_minutes_before,
    ...(schedule.cycle && {
      cycle: {
        takeWeeks: schedule.cycle.take_weeks,
        skipWeeks: schedule.cycle.skip_weeks,
      },
    }),
    ...(api.note && { note: api.note }),
    startDate: schedule.start_date,
  };
}

export function toApiInput(schedule: Schedule): ApiMedicationInput {
  return {
    name: schedule.name,
    form: schedule.form ?? null,
    colour: schedule.colour,
    note: schedule.note ?? null,
    schedule: {
      frequency: toApiFrequency(schedule.frequency),
      intakes: schedule.intakes.map(({ time, quantity, unit }) => ({
        time,
        quantity,
        unit,
      })),
      remind_minutes_before: schedule.remindMinutesBefore,
      cycle: schedule.cycle
        ? {
            take_weeks: schedule.cycle.takeWeeks,
            skip_weeks: schedule.cycle.skipWeeks,
          }
        : null,
      start_date: schedule.startDate,
    },
  };
}
