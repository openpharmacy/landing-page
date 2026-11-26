import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";

export async function POST() {
  if (!(await getSession())) {
    return NextResponse.json(
      { error: "Not authenticated", signIn: true },
      { status: 401 },
    );
  }
  return new NextResponse(null, { status: 204 });
}
