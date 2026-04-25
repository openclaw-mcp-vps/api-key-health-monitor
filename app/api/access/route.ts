import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { createAccessToken } from "@/lib/access";
import { hasPurchaseForEmail } from "@/lib/database";

export const runtime = "nodejs";

const unlockSchema = z.object({
  email: z.string().trim().email()
});

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = unlockSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter the same billing email used at checkout." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const hasPurchase = await hasPurchaseForEmail(email);

  if (!hasPurchase) {
    return NextResponse.json(
      {
        error:
          "No completed purchase was found for that email yet. If you just paid, wait 30 seconds for webhook sync and retry."
      },
      { status: 403 }
    );
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: "akhm_access",
    value: createAccessToken(email),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });

  response.cookies.set({
    name: "akhm_access",
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0)
  });

  return response;
}
