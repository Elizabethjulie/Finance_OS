import { describe, expect, it } from "vitest";
import {
  computeBudgetVsActual,
  generateGoalBasedBudget,
  normalizeMonthlyIncome,
  rebalanceBudgetAllocations,
  summarizeBudgetHealth,
} from "@/lib/finance/budget";

describe("Phase 4: Goal-based budget allocator (lib/finance/budget.ts)", () => {
  it("normalizes monthly income and applies a 20% safety discount to IRREGULAR income", () => {
    const { monthlyIncome, hasIrregularIncome } = normalizeMonthlyIncome(
      [
        {
          amount: "100000.00",
          currency: "KES",
          frequency: "MONTHLY",
          isActive: true,
        },
        {
          amount: "50000.00",
          currency: "KES",
          frequency: "IRREGULAR",
          isActive: true,
        },
      ],
      "KES"
    );

    // 100,000 + (50,000 * 0.80) = 140,000
    expect(hasIrregularIncome).toBe(true);
    expect(monthlyIncome.toFixed(2)).toBe("140000.00");
  });

  it("allocates essentials first, then active goal targets, then discretionary categories with rationale (excluding rent and food)", () => {
    const plan = generateGoalBasedBudget({
      currency: "KES",
      incomeSources: [
        {
          amount: "100000.00",
          currency: "KES",
          frequency: "MONTHLY",
          isActive: true,
        },
      ],
      historicalSpending: [
        { categoryId: "cat_utilities", categoryName: "Utilities", averageMonthlySpend: "25000.00" },
        { categoryId: "cat_transport", categoryName: "Transport", averageMonthlySpend: "15000.00" },
        {
          categoryId: "cat_shopping",
          categoryName: "Shopping",
          averageMonthlySpend: "10000.00",
        },
      ],
      goals: [
        {
          goalId: "g_ef",
          name: "Emergency Fund",
          type: "EMERGENCY_FUND",
          requiredMonthlyContribution: "20000.00",
        },
        {
          goalId: "g_inv",
          name: "MMF Growth",
          type: "INVESTMENT",
          requiredMonthlyContribution: "10000.00",
        },
      ],
      categories: [
        { id: "cat_utilities", name: "Utilities" },
        { id: "cat_transport", name: "Transport" },
        { id: "cat_savings", name: "Savings" },
        { id: "cat_investment", name: "Investment" },
        { id: "cat_shopping", name: "Shopping" },
      ],
    });

    expect(plan.expectedIncome).toBe("100000.00");
    // Essentials = 25000 + 15000 = 40000
    // Goals = 20000 (Savings) + 10000 (Investment) = 30000
    // Discretionary = 10000 (Shopping)
    // Total allocated = 80000, unallocated = 20000
    expect(plan.savingsTarget).toBe("30000.00");
    expect(plan.totalAllocated).toBe("80000.00");
    expect(plan.unallocated).toBe("20000.00");
    expect(plan.rationale).toContain("Expected monthly income in KES is 100000.00");
    expect(plan.rationale).toContain("Essential living expenses (transport, health, utilities) receive 40000.00 KES");
    expect(plan.rationale).toContain("Savings and investment goals receive 30000.00 KES");
  });

  it("omits rent, food, education, and family and matches the user proportional budget allocation", () => {
    const plan = generateGoalBasedBudget({
      currency: "KES",
      incomeSources: [
        {
          amount: "27200.00",
          currency: "KES",
          frequency: "MONTHLY",
          isActive: true,
        },
      ],
      historicalSpending: [],
      goals: [],
      categories: [
        { id: "c1", name: "Rent" },
        { id: "c2", name: "Food" },
        { id: "c3", name: "Education" },
        { id: "c4", name: "Family" },
        { id: "c5", name: "Transport" },
        { id: "c6", name: "Savings" },
        { id: "c7", name: "Health" },
        { id: "c8", name: "Shopping" },
        { id: "c9", name: "Utilities" },
        { id: "c10", name: "Other" },
        { id: "c11", name: "Giving" },
        { id: "c12", name: "Entertainment" },
      ],
    });

    const catMap = new Map(plan.categories.map((c) => [c.categoryName.toLowerCase(), c.allocated]));

    // Excluded categories must not be in the generated plan
    expect(catMap.has("rent")).toBe(false);
    expect(catMap.has("food")).toBe(false);
    expect(catMap.has("education")).toBe(false);
    expect(catMap.has("family")).toBe(false);

    // Exact requested amounts on 27,200 KES base:
    expect(catMap.get("transport")).toBe("10000.00");
    expect(catMap.get("savings")).toBe("4000.00");
    expect(catMap.get("health")).toBe("2000.00");
    expect(catMap.get("shopping")).toBe("2000.00");
    expect(catMap.get("utilities")).toBe("1500.00");
    expect(catMap.get("other")).toBe("5000.00");
    expect(catMap.get("giving")).toBe("1200.00");
    expect(catMap.get("entertainment")).toBe("1500.00");

    expect(plan.totalAllocated).toBe("27200.00");
    expect(plan.unallocated).toBe("0.00");
  });

  it("omits rent and food categories and generates sensible, clean amounts without irregular divisions", () => {
    const plan = generateGoalBasedBudget({
      currency: "KES",
      incomeSources: [
        {
          amount: "50000.00",
          currency: "KES",
          frequency: "MONTHLY",
          isActive: true,
        },
      ],
      historicalSpending: [],
      goals: [],
      categories: [
        { id: "c1", name: "Rent" },
        { id: "c2", name: "Food" },
        { id: "c3", name: "Utilities" },
        { id: "c4", name: "Transport" },
        { id: "c5", name: "Health" },
        { id: "c6", name: "Savings" },
        { id: "c7", name: "Shopping" },
        { id: "c8", name: "Entertainment" },
      ],
    });

    // Rent and Food must be omitted
    const catNames = plan.categories.map((c) => c.categoryName.toLowerCase());
    expect(catNames).not.toContain("rent");
    expect(catNames).not.toContain("food");

    // Transport receives 36.8% of 50,000 = 18,400
    const transportItem = plan.categories.find((c) => c.categoryName.toLowerCase() === "transport");
    expect(transportItem?.allocated).toBe("18400.00");

    // All allocated amounts must be clean round numbers (multiples of 50 or 100)
    for (const item of plan.categories) {
      const num = Number(item.allocated);
      expect(num % 50).toBe(0);
      expect(num).toBeGreaterThan(0);
    }

    // Must not exceed total income
    expect(Number(plan.totalAllocated)).toBeLessThanOrEqual(50000);
    expect(Number(plan.unallocated)).toBeGreaterThanOrEqual(0);
  });

  it("compares budget allocations against actual spending and flags over-budget categories", () => {
    const vsActual = computeBudgetVsActual(
      {
        id: "bud_1",
        year: 2026,
        month: 10,
        currency: "KES",
        expectedIncome: "100000.00",
        totalAllocated: "45000.00",
        savingsTarget: "15000.00",
        rationale: "Test rationale",
        categories: [
          {
            categoryId: "cat_rent",
            categoryName: "Rent",
            allocated: "30000.00",
            isEssential: true,
          },
          {
            categoryId: "cat_food",
            categoryName: "Food",
            allocated: "15000.00",
            isEssential: true,
          },
        ],
      },
      {
        cat_rent: "30000.00",
        cat_food: "18000.00",
      }
    );

    expect(vsActual.totalActualSpending).toBe("48000.00");
    expect(vsActual.totalRemaining).toBe("-3000.00");
    const foodRow = vsActual.categories.find((c) => c.categoryId === "cat_food");
    expect(foodRow?.isOverBudget).toBe(true);
    expect(foodRow?.percentUsed).toBe("120.00");
  });

  it("supports Budget Planner V2 lifestyle profiles (Lean High-Saver & Global Urban)", () => {
    const leanPlan = generateGoalBasedBudget({
      currency: "KES",
      profile: "FIXED_COST_LEAN",
      incomeSources: [
        { amount: "100000.00", currency: "KES", frequency: "MONTHLY", isActive: true },
      ],
      historicalSpending: [],
      goals: [],
      categories: [
        { id: "c_tr", name: "Transport" },
        { id: "c_ut", name: "Utilities" },
        { id: "c_he", name: "Health" },
        { id: "c_sa", name: "Savings" },
        { id: "c_sh", name: "Shopping" },
      ],
    });

    const savingsRow = leanPlan.categories.find((c) => c.categoryName === "Savings");
    // Lean High-Saver directs 25% fallback to Savings (25,000 KES)
    expect(savingsRow?.allocated).toBe("25000.00");
    expect(leanPlan.rationale).toContain("Lean High-Saver");
    expect(Number(leanPlan.totalAllocated)).toBeLessThanOrEqual(100000);

    const eurPlan = generateGoalBasedBudget({
      currency: "EUR",
      profile: "CURRENCY_GLOBAL",
      includeFixedCategories: true,
      incomeSources: [
        { amount: "3000.00", currency: "EUR", frequency: "MONTHLY", isActive: true },
      ],
      historicalSpending: [],
      goals: [],
      categories: [
        { id: "c_rent", name: "Rent" },
        { id: "c_food", name: "Food" },
        { id: "c_tr", name: "Transport" },
        { id: "c_sa", name: "Savings" },
      ],
    });

    const eurMap = new Map(eurPlan.categories.map((c) => [c.categoryName.toLowerCase(), c.allocated]));
    expect(eurMap.has("rent")).toBe(true);
    expect(eurMap.has("food")).toBe(true);
    // EUR allocations round cleanly to multiples of 5
    for (const item of eurPlan.categories) {
      expect(Number(item.allocated) % 5).toBe(0);
    }
    expect(Number(eurPlan.totalAllocated)).toBeLessThanOrEqual(3000);
  });

  it("supports controlled re-inclusion of fixed obligations with exact pass-through amounts", () => {
    const plan = generateGoalBasedBudget({
      currency: "KES",
      profile: "FAMILY_HOUSEHOLD",
      includeFixedCategories: true,
      fixedObligations: {
        rent: "35000.00",
        food: "15000.00",
      },
      incomeSources: [
        { amount: "100000.00", currency: "KES", frequency: "MONTHLY", isActive: true },
      ],
      historicalSpending: [],
      goals: [],
      categories: [
        { id: "c_rent", name: "Rent" },
        { id: "c_food", name: "Food" },
        { id: "c_tr", name: "Transport" },
        { id: "c_sa", name: "Savings" },
        { id: "c_ot", name: "Other" },
      ],
    });

    const map = new Map(plan.categories.map((c) => [c.categoryName.toLowerCase(), c.allocated]));
    expect(map.get("rent")).toBe("35000.00");
    expect(map.get("food")).toBe("15000.00");
    expect(Number(plan.totalAllocated)).toBeLessThanOrEqual(100000);
  });

  it("rebalances unlocked allocations proportionally while preserving locked envelopes", () => {
    const rebalanced = rebalanceBudgetAllocations({
      allocations: {
        cat_transport: "10000.00",
        cat_savings: "5000.00",
        cat_shopping: "15000.00",
        cat_other: "15000.00",
      },
      lockedIds: new Set(["cat_transport", "cat_savings"]),
      targetTotal: "35000.00",
      currency: "KES",
    });

    // Locked envelopes stay exact: 10000 + 5000 = 15000
    expect(rebalanced.allocations.cat_transport).toBe("10000.00");
    expect(rebalanced.allocations.cat_savings).toBe("5000.00");
    expect(rebalanced.lockedTotal).toBe("15000.00");

    // Remaining 20,000 split evenly (50/50) between shopping & other => 10,000 each
    expect(rebalanced.allocations.cat_shopping).toBe("10000.00");
    expect(rebalanced.allocations.cat_other).toBe("10000.00");
    expect(rebalanced.unlockedTotal).toBe("20000.00");
    expect(rebalanced.unallocated).toBe("0.00");
  });

  it("summarizes pre-spend buffer and right vs. wrong spending health accurately", () => {
    const summary = computeBudgetVsActual(
      {
        id: "bud_health",
        year: 2026,
        month: 12,
        currency: "KES",
        expectedIncome: "50000.00",
        totalAllocated: "42000.00",
        savingsTarget: "10000.00",
        rationale: "Health check",
        categories: [
          { categoryId: "c_tr", categoryName: "Transport", allocated: "10000.00", isEssential: true },
          { categoryId: "c_ut", categoryName: "Utilities", allocated: "2000.00", isEssential: true },
          { categoryId: "c_sh", categoryName: "Shopping", allocated: "10000.00", isEssential: false },
          { categoryId: "c_ot", categoryName: "Other", allocated: "20000.00", isEssential: false },
        ],
      },
      {
        c_tr: "10000.00", // Exact match (100%)
        c_ut: "1800.00", // Nearing limit (90%)
        c_sh: "11500.00", // Over budget by 1,500
        c_ot: "5000.00", // Healthy on track (25%)
      }
    );

    const health = summarizeBudgetHealth(summary);
    expect(health.unallocatedBuffer).toBe("8000.00");
    expect(health.isOverIncomeAllocated).toBe(false);
    expect(health.exactMatchCount).toBe(1);
    expect(health.nearingLimitCount).toBe(1);
    expect(health.overBudgetCount).toBe(1);
    expect(health.onTrackCount).toBe(1);
    expect(health.overBudgetTotal).toBe("1500.00");
    expect(health.attentionCategoryIds).toEqual(["c_ut", "c_sh"]);
    expect(health.onTrackCategoryIds).toEqual(["c_tr", "c_ot"]);
  });
});

