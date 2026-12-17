import { z } from "zod";

import {
  scriptIdSchema,
  tagsSchema,
} from "@/features/scripts/model/validation";
import { updateScriptTags } from "@/lib/api/op/scripts";

import { findScript, scriptsRoute } from "../handler";

const bodySchema = z.object({ id: scriptIdSchema, tags: tagsSchema });

export function POST(request: Request) {
  return scriptsRoute(request, bodySchema, async (session, { id, tags }) => {
    const script = await findScript(session, id);
    await updateScriptTags(session, script.prescription_dspid, tags);
  });
}
