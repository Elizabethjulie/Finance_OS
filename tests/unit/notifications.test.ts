import { describe, expect, it } from "vitest";
import { buildFinancialNotifications } from "@/lib/finance/notifications";
import type { BudgetVsActualSummary } from "@/lib/finance/budget";
import type { ComputedGoalProgress } from "@/lib/finance/goals";

describe("Deterministic Notifications Engine (lib/finance/notifications.ts)", () => {
  it("returns an empty array when budgets, goals, and ledger are all healthy", () => {
    const notifications = buildFinancialNotifications({
      budgets: [],
      goals: [],
      uncategorizedExpenseCount: 0,
      activeInsightsCount: 0,
      baseCurrency: "KES",
    });

    expect(notifications).toEqual([]);
  });

  it("emits over-budget warnings, nearing-limit info, goal alerts, uncategorized counts, and insight notices sorted by severity", () => {
    const budget: BudgetVsActualSummary = {
      budgetId: "bud_1",
      year: 2026,
      month: 11,
      currency: "KES",
      expectedIncome: "50000.00",
      totalAllocated: "30000.00",
      totalActualSpending: "29000.00",
      totalRemaining: "1000.00",
      savingsTarget: "10000.00",
      rationale: "Test",
      categories: [
        {
          categoryId: "c_shop",
          categoryName: "Shopping",
          isEssential: false,
          allocated: "5000.00",
          actual: "6200.00",
          remaining: "-1200.00",
          percentUsed: "124.00",
          isOverBudget: true,
        },
        {
          categoryId: "c_trans",
          categoryName: "Transport",
          isEssential: true,
          allocated: "10000.00",
          actual: "9000.00",
          remaining: "1000.00",
          percentUsed: "90.00",
          isOverBudget: false,
        },
      ],
    };

    const goals: ComputedGoalProgress[] = [
      {
        goalId: "g_1",
        name: "Emergency Fund",
        type: "EMERGENCY_FUND",
        currency: "KES",
        targetAmount: "100000.00",
        startingAmount: "10000.00",
        contributedAmount: "10000.00",
        currentAmount: "20000.00",
        remainingAmount: "80000.00",
        percentComplete: "20.00",
        monthsRemaining: 4,
        isPastDeadline: false,
        requiredMonthlyContribution: "20000.00",
        status: "BEHIND",
        targetDate: "2027-03-01T00:00:00.000Z",
        assumptions: [],
      },
      {
        goalId: "g_2",
        name: "Laptop",
        type: "SAVINGS",
        currency: "KES",
        targetAmount: "50000.00",
        startingAmount: "50000.00",
        contributedAmount: "0.00",
        currentAmount: "50000.00",
        remainingAmount: "0.00",
        percentComplete: "100.00",
        monthsRemaining: 0,
        isPastDeadline: false,
        requiredMonthlyContribution: "0.00",
        status: "COMPLETED",
        targetDate: "2026-12-01T00:00:00.000Z",
        assumptions: [],
      },
    ];

    const notifications = buildFinancialNotifications({
      budgets: [budget],
      goals,
      uncategorizedExpenseCount: 3,
      activeInsightsCount: 2,
      baseCurrency: "KES",
    });

    expect(notifications).toHaveLength(6);
    // Warnings come first
    expect(notifications[0].severity).toBe("warning");
    expect(notifications[1].severity).toBe("warning");
    expect(notifications.map((n) => n.title)).toContain("Shopping is over budget");
    expect(notifications.map((n) => n.title)).toContain("Transport nearing limit");
    expect(notifications.map((n) => n.title)).toContain("Behind pace on Emergency Fund");
    expect(notifications.map((n) => n.title)).toContain("Goal reached: Laptop");
    expect(notifications.map((n) => n.title)).toContain("3 uncategorized expenses");
    expect(notifications.map((n) => n.title)).toContain("2 monthly AI insights ready");
  });
});
