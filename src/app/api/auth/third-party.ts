import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";

import { googleNames } from "@/features/auth/server/google-names";
import { thirdPartyLogin } from "@/lib/api/op/identity";
import { apiErrorResponse, invalidRequest } from "@/lib/api/op/respond";
import { getDeviceId, writeSession } from "@/lib/auth/session";

const bodySchema = z.object({
  id_token: z.string().min(1).max(10_000),
  nonce: z.string().min(1).max(512).optional(),
  name: z.string().trim().min(1).max(255).optional(),
  surname: z.string().trim().min(1).max(255).optional(),
});

export function thirdPartySignIn(provider: "google" | "apple") {
  return async function POST(request: Request) {
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return invalidRequest(body.error);

    const names =
      provider === "google" ? googleNames(body.data.id_token) : body.data;

    try {
      const auth = await thirdPartyLogin(
        { provider, ...body.data },
        await getDeviceId(),
      );
      const user = {
        ...auth,
        name: auth.name || names.name || "",
        surname: auth.surname || names.surname || "",
      };
      await writeSession(user, { remember: true, method: provider });
      return NextResponse.json({
        user: {
          id: user.uid,
          email: user.email,
          name: `${user.name} ${user.surname}`.trim(),
        },
        isNewUser: auth.is_new_user === true,
      });
    } catch (error) {
      return apiErrorResponse(error, (e) =>
        /disabled/i.test(e.message) ? 403 : e.status === 400 ? 401 : e.status,
      );
    }
  };
}
