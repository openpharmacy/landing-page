import { z } from "zod";

import {
  normaliseToken,
  scriptTokenSchema,
} from "@/features/scripts/model/validation";
import { ApiError } from "@/lib/api/errors";
import {
  addScriptByToken,
  deleteScript,
  fetchEscripts,
} from "@/lib/api/op/scripts";

import { scriptsRoute } from "../handler";

const bodySchema = z.object({ token: scriptTokenSchema });

export function POST(request: Request) {
  return scriptsRoute(request, bodySchema, async (session, { token }) => {
    const { scripts } = await fetchEscripts(session);
    if (scripts.some((s) => normaliseToken(s.prescription_dspid) === token)) {
      throw new ApiError({
        message: "This script is already in your list.",
        status: 409,
        code: "duplicate",
      });
    }
    await addScriptByToken(session, token);
    const added = (
      await fetchEscripts(session, { withheld: true })
    ).scripts.find((s) => normaliseToken(s.prescription_dspid) === token);
    const status = added?.prescription_status?.trim().toLowerCase();
    if (added && status !== "active") {
      await deleteScript(session, added.prescription_dspid).catch((error) => {
        console.error("Deleting a script that is not active failed", error);
      });
      throw new ApiError({
        message: `This script is ${status || "not active"} and cannot be added.`,
        status: 422,
        code: "inactive",
      });
    }
  });
}
