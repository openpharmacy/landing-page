import { z } from "zod";

import { deleteMedication } from "@/lib/api/op/medications";

import { scriptsRoute } from "../../scripts/handler";

const bodySchema = z.object({ id: z.string().regex(/^\d+$/) });

export function POST(request: Request) {
  return scriptsRoute(request, bodySchema, (session, { id }) =>
    deleteMedication(session, Number(id)).then(() => undefined),
  );
}
