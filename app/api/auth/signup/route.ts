import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { signupSchema } from "@/lib/validation/auth";
import { signupUser, EmailAlreadyExistsError } from "@/services/auth/signup";
import { verifySignupInviteCode } from "@/lib/security/invite";
import {
  checkRateLimit,
  extractClientIpFromHeaders,
  RATE_LIMITS,
} from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const clientIp = extractClientIpFromHeaders(request.headers);
    const rl = checkRateLimit(`api:signup:ip:${clientIp}`, RATE_LIMITS.SIGNUP);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsedJson = await request.json();
      if (!parsedJson || typeof parsedJson !== "object" || Array.isArray(parsedJson)) {
        return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
      }
      body = parsedJson as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const inviteCode = typeof body.inviteCode === "string" ? body.inviteCode : undefined;
    const inviteCheck = verifySignupInviteCode(inviteCode);
    if (!inviteCheck.ok) {
      return NextResponse.json({ error: inviteCheck.error }, { status: 403 });
    }

    const input = signupSchema.parse(body);
    const user = await signupUser(input);
    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid signup input." },
        { status: 400 }
      );
    }
    if (err instanceof EmailAlreadyExistsError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    console.error("POST /api/auth/signup failed");
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
