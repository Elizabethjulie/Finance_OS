import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/auth/session";
import { suggestCategoryForUser } from "@/services/ai/categorization";
import { checkRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import type { Currency } from "@/lib/generated/prisma/client";

export const dynamic = "force-dynamic";

const categorizeRequestSchema = z.object({
  description: z.string().trim().min(1, "Description is required").max(200, "Description is too long."),
  amount: z.string().trim().max(20).optional(),
  currency: z.enum(["KES", "EUR", "GBP", "USD"]).optional(),
});

export async function POST(request: Request) {
  try {
    const userId = await requireUserId();
    const rl = checkRateLimit(`api:ai:cat:${userId}`, RATE_LIMITS.AI_CATEGORIZE);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many categorization requests. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const input = categorizeRequestSchema.parse(body);

    const suggestion = await suggestCategoryForUser(userId, {
      description: input.description,
      amount: input.amount || "0.00",
      currency: (input.currency as Currency) || "KES",
    });

    return NextResponse.json({ suggestion }, { status: 200 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthenticated." }, { status: 401 });
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid input parameters." },
        { status: 400 }
      );
    }
    console.error("POST /api/ai/categorize failed");
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
