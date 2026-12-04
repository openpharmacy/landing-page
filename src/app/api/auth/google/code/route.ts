import { NextResponse } from "next/server";
import { z } from "zod";

import { googleClientSecret } from "@/config/server-env";
import {
  exchangeGoogleCode,
  GoogleCodeRefused,
} from "@/features/auth/server/google-code";
import { apiErrorResponse, invalidRequest } from "@/lib/api/op/respond";

import { thirdPartySignIn } from "../../third-party";

const bodySchema = z.object({
  code: z.string().min(1).max(2048).regex(/^\S+$/),
});

const signInWithGoogle = thirdPartySignIn("google");

export async function POST(request: Request) {
  const secret = googleClientSecret();
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  if (!secret || !clientId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidRequest(body.error);

  let idToken: string;
  try {
    idToken = await exchangeGoogleCode(body.data.code, {
      id: clientId,
      secret,
    });
  } catch (error) {
    if (!(error instanceof GoogleCodeRefused)) return apiErrorResponse(error);
    console.error("Google refused the sign-in code:", error.reason);
    return NextResponse.json(
      { error: "Google sign-in failed. Please try again." },
      { status: 401 },
    );
  }

  return signInWithGoogle(
    new Request(request.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_token: idToken }),
    }),
  );
}
