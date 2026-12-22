"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUserId } from "@/lib/auth/session";
import { generateAndSaveMonthlyInsights, dismissInsight } from "@/services/ai/insights";
import { checkRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import type { Currency } from "@/lib/generated/prisma/client";

const generateInsightsInputSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  currency: z.enum(["KES", "EUR", "USD", "GBP"]),
  locale: z.enum(["en", "fr"]).optional().default("en"),
});

export async function generateInsightsAction(input: {
  year: number;
  month: number;
  currency: Currency;
  locale?: "en" | "fr";
}) {
  try {
    const userId = await requireUserId();
    const rl = checkRateLimit(`ai:insights:${userId}`, RATE_LIMITS.AI_INSIGHTS);
    if (!rl.allowed) {
      return {
        error: "You have refreshed insights several times recently. Please wait a few minutes.",
      };
    }

    const parsed = generateInsightsInputSchema.parse(input);
    const insights = await generateAndSaveMonthlyInsights(userId, {
      year: parsed.year,
      month: parsed.month,
      currency: parsed.currency as Currency,
      locale: parsed.locale,
    });
    revalidatePath("/dashboard/insights");
    return { success: true, insights };
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      return { error: err.issues[0]?.message ?? "Invalid insights parameters." };
    }
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return { error: "Please log in to continue." };
    }
    console.error("generateInsightsAction failed");
    return {
      error: "Failed to generate financial insights. Please try again.",
    };
  }
}

export async function dismissInsightAction(insightId: string) {
  try {
    const userId = await requireUserId();
    if (!insightId || typeof insightId !== "string" || insightId.length > 64) {
      return { error: "Invalid insight identifier." };
    }
    const success = await dismissInsight(userId, insightId);
    revalidatePath("/dashboard/insights");
    return { success };
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return { error: "Please log in to continue." };
    }
    console.error("dismissInsightAction failed");
    return {
      error: "Failed to dismiss insight. Please try again.",
    };
  }
}
