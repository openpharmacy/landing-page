import { z } from "zod";

import {
  normaliseToken,
  scriptTokenSchema,
} from "@/features/scripts/model/validation";
import { ApiError } from "@/lib/api/errors";
import { addScriptByToken, fetchEscripts } from "@/lib/api/op/scripts";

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
  });
}
