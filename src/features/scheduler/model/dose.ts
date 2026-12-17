import type { DoseUnit, Intake } from "./schedule";

const UNIT_NOUN: Record<DoseUnit, [string, string]> = {
  Tablet: ["tablet", "tablets"],
  Capsule: ["capsule", "capsules"],
  Liquid: ["drop", "drops"],
  Spray: ["spray", "sprays"],
  Ointment: ["application", "applications"],
  Gel: ["application", "applications"],
  Injection: ["injection", "injections"],
  Powder: ["sachet", "sachets"],
};

export function doseLabel({
  quantity,
  unit,
}: Pick<Intake, "quantity" | "unit">) {
  const [one, many] = UNIT_NOUN[unit];
  return `${quantity} ${quantity === 1 ? one : many}`;
}
