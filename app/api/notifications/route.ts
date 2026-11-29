import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import type { Currency } from "@/lib/generated/prisma/client";
import { getBudgetWithActuals } from "@/services/budget/budget";
import { listGoalsWithProgress } from "@/services/goal/goal";
import { buildFinancialNotifications } from "@/lib/finance/notifications";

export const dynamic = "force-dynamic";

const CURRENCIES: readonly Currency[] = ["KES", "EUR", "USD", "GBP"];

export async function GET() {
  try {
    const userId = await requireUserId();

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { baseCurrency: true },
    });
    const baseCurrency: Currency = user?.baseCurrency ?? "KES";

    const nairobiParts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "numeric",
    }).formatToParts(new Date());
    const currentYear = Number(
      nairobiParts.find((p) => p.type === "year")?.value ?? new Date().getUTCFullYear()
    );
    const currentMonth = Number(
      nairobiParts.find((p) => p.type === "month")?.value ?? new Date().getUTCMonth() + 1
    );

    const [budgetResults, goals, uncategorizedExpenseCount, activeInsightsCount] =
      await Promise.all([
        Promise.all(
          CURRENCIES.map((currency) =>
            getBudgetWithActuals(userId, { year: currentYear, month: currentMonth, currency })
          )
        ),
        listGoalsWithProgress(userId),
        prisma.transaction.count({
          where: {
            userId,
            deletedAt: null,
            type: "EXPENSE",
            categoryId: null,
          },
        }),
        prisma.aIInsight.count({
          where: {
            userId,
            year: currentYear,
            month: currentMonth,
            isDismissed: false,
          },
        }),
      ]);

    const budgets = budgetResults.filter((b): b is NonNullable<typeof b> => b !== null);

    const notifications = buildFinancialNotifications({
      budgets,
      goals,
      uncategorizedExpenseCount,
      activeInsightsCount,
      baseCurrency,
    });

    return NextResponse.json(
      {
        notifications,
        generatedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthenticated." }, { status: 401 });
    }
    console.error("GET /api/notifications failed:", err);
    return NextResponse.json({ error: "Failed to load notifications." }, { status: 500 });
  }
}
