import type { Currency } from "@/lib/generated/prisma/client";
import type { BudgetVsActualSummary } from "@/lib/finance/budget";
import type { ComputedGoalProgress } from "@/lib/finance/goals";
import { formatMoneyWithCurrency } from "@/lib/finance/money";

export type NotificationSeverity = "warning" | "info" | "success";
export type NotificationCategory = "budget" | "goal" | "ledger" | "insight";

export interface FinancialNotification {
  id: string;
  severity: NotificationSeverity;
  category: NotificationCategory;
  title: string;
  message: string;
  href: string;
  currency?: Currency;
}

/**
 * Pure deterministic builder that derives actionable notifications strictly
 * from verified ledger, budget, goal, and AI insight data. Zero dummy items.
 */
export function buildFinancialNotifications(input: {
  budgets: BudgetVsActualSummary[];
  goals: ComputedGoalProgress[];
  uncategorizedExpenseCount: number;
  activeInsightsCount: number;
  baseCurrency: Currency;
}): FinancialNotification[] {
  const alerts: FinancialNotification[] = [];

  // 1. Over-budget & nearing-limit budget envelopes
  for (const budget of input.budgets) {
    for (const cat of budget.categories) {
      const percent = Number(cat.percentUsed) || 0;
      if (cat.isOverBudget) {
        const overrun = Math.abs(Number(cat.remaining) || 0).toFixed(2);
        alerts.push({
          id: `budget-over-${budget.budgetId}-${cat.categoryId}`,
          severity: "warning",
          category: "budget",
          title: `${cat.categoryName} is over budget`,
          message: `Exceeded ${budget.currency} envelope by ${formatMoneyWithCurrency(overrun, budget.currency)} (${cat.percentUsed}% used).`,
          href: `/dashboard/budgets?year=${budget.year}&month=${budget.month}&currency=${budget.currency}`,
          currency: budget.currency,
        });
      } else if (percent >= 85 && Number(cat.allocated) > 0) {
        alerts.push({
          id: `budget-near-${budget.budgetId}-${cat.categoryId}`,
          severity: "info",
          category: "budget",
          title: `${cat.categoryName} nearing limit`,
          message: `${cat.percentUsed}% utilized — ${formatMoneyWithCurrency(cat.remaining, budget.currency)} remaining cushion.`,
          href: `/dashboard/budgets?year=${budget.year}&month=${budget.month}&currency=${budget.currency}`,
          currency: budget.currency,
        });
      }
    }
  }

  // 2. Goal pacing & completion notifications
  for (const goal of input.goals) {
    if (goal.status === "OVERDUE") {
      alerts.push({
        id: `goal-overdue-${goal.goalId}`,
        severity: "warning",
        category: "goal",
        title: `Goal overdue: ${goal.name}`,
        message: `${formatMoneyWithCurrency(goal.remainingAmount, goal.currency)} remaining past target date.`,
        href: `/dashboard/goals?currency=${goal.currency}`,
        currency: goal.currency,
      });
    } else if (goal.status === "BEHIND") {
      alerts.push({
        id: `goal-behind-${goal.goalId}`,
        severity: "warning",
        category: "goal",
        title: `Behind pace on ${goal.name}`,
        message: `Contribute ${formatMoneyWithCurrency(goal.requiredMonthlyContribution, goal.currency)}/mo to reach your deadline.`,
        href: `/dashboard/goals?currency=${goal.currency}`,
        currency: goal.currency,
      });
    } else if (goal.status === "COMPLETED") {
      alerts.push({
        id: `goal-done-${goal.goalId}`,
        severity: "success",
        category: "goal",
        title: `Goal reached: ${goal.name}`,
        message: `100% funded (${formatMoneyWithCurrency(goal.currentAmount, goal.currency)}).`,
        href: `/dashboard/goals?currency=${goal.currency}`,
        currency: goal.currency,
      });
    }
  }

  // 3. Uncategorized expenses excluded from budget envelopes
  if (input.uncategorizedExpenseCount > 0) {
    const count = input.uncategorizedExpenseCount;
    alerts.push({
      id: `ledger-uncategorized-${count}`,
      severity: "info",
      category: "ledger",
      title: `${count} uncategorized expense${count === 1 ? "" : "s"}`,
      message: "Assign categories in the Transactions Ledger so they track accurately inside your budget envelopes.",
      href: `/dashboard/transactions?currency=${input.baseCurrency}`,
      currency: input.baseCurrency,
    });
  }

  // 4. Unread AI monthly insights
  if (input.activeInsightsCount > 0) {
    const count = input.activeInsightsCount;
    alerts.push({
      id: `insights-active-${count}`,
      severity: "success",
      category: "insight",
      title: `${count} monthly AI insight${count === 1 ? "" : "s"} ready`,
      message: "Review verified ledger observations and click 'Why?' to inspect underlying calculations.",
      href: "/dashboard/insights",
    });
  }

  // Sort warnings first, then info, then success
  const order: Record<NotificationSeverity, number> = {
    warning: 0,
    info: 1,
    success: 2,
  };
  return alerts.sort((a, b) => order[a.severity] - order[b.severity]);
}
