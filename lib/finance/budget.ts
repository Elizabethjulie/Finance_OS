import Decimal from "decimal.js";
import type { Currency, Frequency, GoalType } from "@/lib/generated/prisma/client";
import { formatAmount, toDecimal } from "@/lib/finance/money";
import type { BudgetProfile } from "@/lib/validation/budgets";

export type { BudgetProfile };

export type BudgetIncomeSourceRow = {
  amount: string;
  currency: Currency;
  frequency: Frequency;
  isActive: boolean;
};

export type HistoricalCategorySpendRow = {
  categoryId: string;
  categoryName: string;
  averageMonthlySpend: string;
};

export type BudgetGoalNeedRow = {
  goalId: string;
  name: string;
  type: GoalType;
  requiredMonthlyContribution: string;
};

export type AvailableCategoryRow = {
  id: string;
  name: string;
};

export type GeneratedBudgetCategoryItem = {
  categoryId: string;
  categoryName: string;
  allocated: string;
  isEssential: boolean;
  note: string;
};

export type GeneratedBudgetPlan = {
  currency: Currency;
  expectedIncome: string;
  totalAllocated: string;
  savingsTarget: string;
  unallocated: string;
  rationale: string;
  categories: GeneratedBudgetCategoryItem[];
};

export interface BudgetProfileConfig {
  id: BudgetProfile;
  label: string;
  description: string;
  essentialsCap: string;
  savingsFallback: string;
  essentialWeights: Record<string, number>;
  discretionaryWeights: Record<string, number>;
}

/**
 * Fixed living categories excluded by default unless the user opts into
 * `includeFixedCategories: true` (or supplies explicit `fixedObligations`).
 * See docs/frontend/budget-planner.md for V2 lifestyle profile details.
 */
export const FIXED_OPTIONAL_CATEGORY_NAMES = new Set([
  "rent",
  "food",
  "housing",
  "dining",
  "groceries",
  "education",
  "family",
]);

const BASE_ESSENTIAL_CATEGORY_NAMES = new Set([
  "transport",
  "health",
  "utilities",
]);

const FIXED_ESSENTIAL_CATEGORY_NAMES = new Set([
  "rent",
  "housing",
  "food",
  "groceries",
  "education",
  "family",
]);

export const BUDGET_PROFILE_CONFIGS: Record<BudgetProfile, BudgetProfileConfig> = {
  COMMUTER_BASELINE: {
    id: "COMMUTER_BASELINE",
    label: "Commuter & Freelancer",
    description: "Calibrated for high transport mobility, flexible workspace, and 14.7% baseline savings.",
    essentialsCap: "0.60",
    savingsFallback: "0.147",
    essentialWeights: {
      transport: 0.368, // 36.8% (10,000 on 27,200 base)
      health: 0.074, // 7.4% (2,000 on 27,200 base)
      utilities: 0.055, // 5.5% (1,500 on 27,200 base)
      rent: 0.25,
      housing: 0.25,
      food: 0.14,
      groceries: 0.14,
      education: 0.06,
      family: 0.06,
    },
    discretionaryWeights: {
      other: 0.184, // 18.4% (5,000 on 27,200 base)
      shopping: 0.074, // 7.4% (2,000 on 27,200 base)
      entertainment: 0.055, // 5.5% (1,500 on 27,200 base)
      giving: 0.044, // 4.4% (1,200 on 27,200 base)
      dining: 0.04,
    },
  },
  FAMILY_HOUSEHOLD: {
    id: "FAMILY_HOUSEHOLD",
    label: "Family & Household",
    description: "Prioritizes household essentials, utilities, health, education/family, and an 18% safety reserve.",
    essentialsCap: "0.68",
    savingsFallback: "0.18",
    essentialWeights: {
      rent: 0.24,
      housing: 0.24,
      food: 0.16,
      groceries: 0.16,
      transport: 0.14,
      utilities: 0.08,
      health: 0.08,
      education: 0.08,
      family: 0.08,
    },
    discretionaryWeights: {
      other: 0.06,
      shopping: 0.05,
      entertainment: 0.03,
      giving: 0.04,
      dining: 0.03,
    },
  },
  FIXED_COST_LEAN: {
    id: "FIXED_COST_LEAN",
    label: "Lean High-Saver",
    description: "Minimizes discretionary spend to direct 25%+ of monthly income toward savings and investments.",
    essentialsCap: "0.55",
    savingsFallback: "0.25",
    essentialWeights: {
      rent: 0.22,
      housing: 0.22,
      food: 0.12,
      groceries: 0.12,
      transport: 0.18,
      utilities: 0.06,
      health: 0.06,
      education: 0.05,
      family: 0.05,
    },
    discretionaryWeights: {
      other: 0.06,
      shopping: 0.04,
      entertainment: 0.03,
      giving: 0.04,
      dining: 0.02,
    },
  },
  CURRENCY_GLOBAL: {
    id: "CURRENCY_GLOBAL",
    label: "Global Urban (EUR / USD / GBP)",
    description: "Tuned for European/US urban cost ratios with lower transit share and 20% savings target.",
    essentialsCap: "0.62",
    savingsFallback: "0.20",
    essentialWeights: {
      rent: 0.30,
      housing: 0.30,
      food: 0.12,
      groceries: 0.12,
      transport: 0.12,
      utilities: 0.09,
      health: 0.08,
      education: 0.05,
      family: 0.05,
    },
    discretionaryWeights: {
      other: 0.08,
      shopping: 0.06,
      entertainment: 0.05,
      giving: 0.03,
      dining: 0.05,
    },
  },
};

/**
 * Rounds an amount to clean, human-friendly steps to avoid irregular fractional numbers.
 * In KES: rounds to nearest 100 (or 50 if < 500).
 * In EUR/USD/GBP: rounds to nearest 5 (or 1 if < 20).
 */
export function roundToSensibleStep(amount: Decimal, currency: Currency): Decimal {
  if (amount.isZero() || amount.isNegative()) return new Decimal(0);

  if (currency === "KES") {
    if (amount.lt(500)) {
      return amount.div(50).round().mul(50);
    }
    return amount.div(100).round().mul(100);
  } else {
    if (amount.lt(20)) {
      return amount.round();
    }
    return amount.div(5).round().mul(5);
  }
}

/**
 * Normalizes a single income source row into its monthly equivalent in Decimal.
 * Irregular income is discounted by a 20% safety factor (0.80x) so the budget
 * never over-commits unpredictable earnings.
 */
export function normalizeMonthlyIncome(
  sources: BudgetIncomeSourceRow[],
  currency: Currency
): { monthlyIncome: Decimal; hasIrregularIncome: boolean } {
  let total = new Decimal(0);
  let hasIrregularIncome = false;

  for (const src of sources) {
    if (!src.isActive || src.currency !== currency) continue;
    const amt = toDecimal(src.amount);

    switch (src.frequency) {
      case "WEEEKLY":
        total = total.plus(amt.mul(52).div(12));
        break;
      case "BIWEEKLY":
        total = total.plus(amt.mul(26).div(12));
        break;
      case "MONTHLY":
        total = total.plus(amt);
        break;
      case "QUARTERLY":
        total = total.plus(amt.div(3));
        break;
      case "ANNUALLY":
        total = total.plus(amt.div(12));
        break;
      case "IRREGULAR":
        hasIrregularIncome = true;
        total = total.plus(amt.mul("0.80"));
        break;
    }
  }

  return { monthlyIncome: total, hasIrregularIncome };
}

/**
 * Deterministic goal-based monthly budget allocator (Phase 4 & V2).
 * Never uses a flat 50/30/20 rule; instead prioritizes:
 *   0. Optional explicit fixed obligations (e.g. rent, tuition) when opted in
 *   1. Essential living expenses (anchored to historical spend or lifestyle profile weights)
 *   2. Active goal & emergency fund monthly targets (allocated to Savings & Investment categories)
 *   3. Flexible/discretionary spending from remaining income based on historical/profile weights
 */
export function generateGoalBasedBudget(input: {
  currency: Currency;
  incomeSources: BudgetIncomeSourceRow[];
  historicalSpending: HistoricalCategorySpendRow[];
  goals: BudgetGoalNeedRow[];
  categories: AvailableCategoryRow[];
  profile?: BudgetProfile;
  includeFixedCategories?: boolean;
  fixedObligations?: Record<string, string>;
}): GeneratedBudgetPlan {
  const {
    currency,
    incomeSources,
    historicalSpending,
    goals,
    categories,
    profile = "COMMUTER_BASELINE",
    includeFixedCategories = false,
    fixedObligations = {},
  } = input;

  const profileConfig = BUDGET_PROFILE_CONFIGS[profile] ?? BUDGET_PROFILE_CONFIGS.COMMUTER_BASELINE;
  const { monthlyIncome, hasIrregularIncome } = normalizeMonthlyIncome(
    incomeSources,
    currency
  );

  // Normalize fixed obligations keys to lowercase category names
  const normalizedFixedObligations = new Map<string, Decimal>();
  for (const [key, val] of Object.entries(fixedObligations)) {
    const trimmed = String(val ?? "").trim();
    if (!trimmed) continue;
    const dec = toDecimal(trimmed);
    if (dec.gt(0)) {
      normalizedFixedObligations.set(key.trim().toLowerCase(), dec);
    }
  }

  const histByCatId = new Map<string, Decimal>();
  for (const row of historicalSpending) {
    histByCatId.set(row.categoryId, toDecimal(row.averageMonthlySpend));
  }

  const savingsCategory = categories.find(
    (c) => c.name.trim().toLowerCase() === "savings"
  );
  const investmentCategory = categories.find(
    (c) => c.name.trim().toLowerCase() === "investment"
  );

  let requestedSavingsGoals = new Decimal(0);
  let requestedInvestmentGoals = new Decimal(0);
  for (const g of goals) {
    const req = toDecimal(g.requiredMonthlyContribution);
    if (req.lte(0)) continue;
    if (g.type === "INVESTMENT") {
      requestedInvestmentGoals = requestedInvestmentGoals.plus(req);
    } else {
      requestedSavingsGoals = requestedSavingsGoals.plus(req);
    }
  }

  // Classify categories into Fixed Pass-Through, Essentials, Goal buckets, and Discretionary
  const fixedPassThroughCats: Array<{ cat: AvailableCategoryRow; amount: Decimal }> = [];
  const essentialCats: AvailableCategoryRow[] = [];
  const discretionaryCats: AvailableCategoryRow[] = [];

  for (const cat of categories) {
    const lower = cat.name.trim().toLowerCase();
    const explicitFixed = normalizedFixedObligations.get(lower);

    if (explicitFixed && explicitFixed.gt(0)) {
      fixedPassThroughCats.push({ cat, amount: explicitFixed });
      continue;
    }

    if (FIXED_OPTIONAL_CATEGORY_NAMES.has(lower) && !includeFixedCategories) {
      continue;
    }

    if (cat.id === savingsCategory?.id || cat.id === investmentCategory?.id) {
      continue;
    }

    if (
      BASE_ESSENTIAL_CATEGORY_NAMES.has(lower) ||
      (includeFixedCategories && FIXED_ESSENTIAL_CATEGORY_NAMES.has(lower))
    ) {
      essentialCats.push(cat);
    } else {
      discretionaryCats.push(cat);
    }
  }

  const allocatedItems: GeneratedBudgetCategoryItem[] = [];
  let totalFixedAllocated = new Decimal(0);

  // Step 0: Direct fixed obligations (capped strictly at monthlyIncome if income > 0)
  for (const { cat, amount } of fixedPassThroughCats) {
    const remainingForFixed = monthlyIncome.gt(0)
      ? Decimal.max(new Decimal(0), monthlyIncome.minus(totalFixedAllocated))
      : amount;
    const finalAmt = Decimal.min(amount, remainingForFixed);
    if (finalAmt.gt(0)) {
      totalFixedAllocated = totalFixedAllocated.plus(finalAmt);
      allocatedItems.push({
        categoryId: cat.id,
        categoryName: cat.name,
        allocated: formatAmount(finalAmt),
        isEssential: true,
        note: "Fixed contract obligation specified by user.",
      });
    }
  }

  const incomeAfterFixed = Decimal.max(new Decimal(0), monthlyIncome.minus(totalFixedAllocated));

  // Step 1: Compute essential allocations using historical spend or profile weights
  let rawEssentialsTotal = new Decimal(0);
  const rawEssentialsMap = new Map<string, Decimal>();
  for (const cat of essentialCats) {
    const hist = histByCatId.get(cat.id) ?? new Decimal(0);
    const lower = cat.name.trim().toLowerCase();
    let val = hist;
    if (val.isZero() && incomeAfterFixed.gt(0)) {
      const weight = profileConfig.essentialWeights[lower] ?? 0.05;
      val = incomeAfterFixed.mul(weight);
    }
    rawEssentialsMap.set(cat.id, val);
    rawEssentialsTotal = rawEssentialsTotal.plus(val);
  }

  // Cap variable essentials using profile cap against incomeAfterFixed
  const maxEssentialsCap = incomeAfterFixed.gt(0)
    ? incomeAfterFixed.mul(profileConfig.essentialsCap)
    : rawEssentialsTotal;
  const essentialScale =
    rawEssentialsTotal.gt(maxEssentialsCap) && rawEssentialsTotal.gt(0)
      ? maxEssentialsCap.div(rawEssentialsTotal)
      : new Decimal(1);

  let totalEssentialsAllocated = new Decimal(0);

  for (const cat of essentialCats) {
    const raw = rawEssentialsMap.get(cat.id) ?? new Decimal(0);
    const scaled = raw.mul(essentialScale);
    const rounded = roundToSensibleStep(scaled, currency);
    if (rounded.gt(0)) {
      if (
        incomeAfterFixed.gt(0) &&
        totalEssentialsAllocated.plus(rounded).gt(incomeAfterFixed)
      ) {
        continue;
      }
      totalEssentialsAllocated = totalEssentialsAllocated.plus(rounded);
      allocatedItems.push({
        categoryId: cat.id,
        categoryName: cat.name,
        allocated: formatAmount(rounded),
        isEssential: true,
        note:
          histByCatId.has(cat.id) && histByCatId.get(cat.id)?.gt(0)
            ? "Anchored to historical spending."
            : `Essential allocation calibrated to ${profileConfig.label} profile.`,
      });
    }
  }

  // Step 2: Allocate Goal & Emergency Fund requirements out of remaining income
  let remainingIncome = Decimal.max(
    new Decimal(0),
    incomeAfterFixed.minus(totalEssentialsAllocated)
  );

  const totalGoalNeed = requestedSavingsGoals.plus(requestedInvestmentGoals);
  const defaultSavingsFallback =
    totalGoalNeed.isZero() && remainingIncome.gt(0)
      ? Decimal.min(remainingIncome, incomeAfterFixed.mul(profileConfig.savingsFallback))
      : new Decimal(0);

  const desiredSavings = requestedSavingsGoals.plus(defaultSavingsFallback);
  const desiredInvestments = requestedInvestmentGoals;
  const desiredCombinedGoals = desiredSavings.plus(desiredInvestments);

  const goalScale =
    desiredCombinedGoals.gt(remainingIncome) && desiredCombinedGoals.gt(0)
      ? remainingIncome.div(desiredCombinedGoals)
      : new Decimal(1);

  const finalSavingsAllocated = roundToSensibleStep(desiredSavings.mul(goalScale), currency);
  const finalInvestmentAllocated = roundToSensibleStep(desiredInvestments.mul(goalScale), currency);

  if (savingsCategory && finalSavingsAllocated.gt(0)) {
    allocatedItems.push({
      categoryId: savingsCategory.id,
      categoryName: savingsCategory.name,
      allocated: formatAmount(finalSavingsAllocated),
      isEssential: true,
      note: requestedSavingsGoals.gt(0)
        ? "Allocated to meet active savings and emergency fund goal deadlines."
        : `Baseline emergency & savings reserve (${profileConfig.label}).`,
    });
  }

  if (investmentCategory && finalInvestmentAllocated.gt(0)) {
    allocatedItems.push({
      categoryId: investmentCategory.id,
      categoryName: investmentCategory.name,
      allocated: formatAmount(finalInvestmentAllocated),
      isEssential: false,
      note: "Allocated for active investment goals.",
    });
  }

  const totalGoalAllocated = (savingsCategory ? finalSavingsAllocated : new Decimal(0)).plus(
    investmentCategory ? finalInvestmentAllocated : new Decimal(0)
  );

  remainingIncome = Decimal.max(new Decimal(0), remainingIncome.minus(totalGoalAllocated));

  // Step 3: Allocate Discretionary categories from remaining income
  let rawDiscretionaryTotal = new Decimal(0);
  const rawDiscretionaryMap = new Map<string, Decimal>();
  for (const cat of discretionaryCats) {
    const hist = histByCatId.get(cat.id) ?? new Decimal(0);
    const lower = cat.name.trim().toLowerCase();
    let val = hist;
    if (val.isZero() && remainingIncome.gt(0)) {
      const weight = profileConfig.discretionaryWeights[lower] ?? 0.03;
      val = incomeAfterFixed.mul(weight);
    }
    rawDiscretionaryMap.set(cat.id, val);
    rawDiscretionaryTotal = rawDiscretionaryTotal.plus(val);
  }

  const discretionaryScale =
    rawDiscretionaryTotal.gt(remainingIncome) && rawDiscretionaryTotal.gt(0)
      ? remainingIncome.div(rawDiscretionaryTotal)
      : new Decimal(1);

  let totalDiscretionaryAllocated = new Decimal(0);
  for (const cat of discretionaryCats) {
    const raw = rawDiscretionaryMap.get(cat.id) ?? new Decimal(0);
    const scaled = raw.mul(discretionaryScale);
    const rounded = roundToSensibleStep(scaled, currency);
    if (rounded.gt(0)) {
      if (totalDiscretionaryAllocated.plus(rounded).gt(remainingIncome) && remainingIncome.gt(0)) {
        continue;
      }
      totalDiscretionaryAllocated = totalDiscretionaryAllocated.plus(rounded);
      allocatedItems.push({
        categoryId: cat.id,
        categoryName: cat.name,
        allocated: formatAmount(rounded),
        isEssential: false,
        note: "Flexible allocation after essentials and goal contributions.",
      });
    }
  }

  const combinedEssentials = totalFixedAllocated.plus(totalEssentialsAllocated);
  const totalAllocated = combinedEssentials
    .plus(totalGoalAllocated)
    .plus(totalDiscretionaryAllocated);
  const unallocated = Decimal.max(new Decimal(0), monthlyIncome.minus(totalAllocated));

  const essentialLabel =
    includeFixedCategories || totalFixedAllocated.gt(0)
      ? "Essential & fixed living expenses"
      : "Essential living expenses (transport, health, utilities)";

  const rationaleParts: string[] = [
    `Expected monthly income in ${currency} is ${formatAmount(monthlyIncome)}${
      hasIrregularIncome ? " (includes a 20% safety buffer on irregular income)" : ""
    }${profile !== "COMMUTER_BASELINE" ? ` using the ${profileConfig.label} profile` : ""}.`,
    `${essentialLabel} receive ${formatAmount(combinedEssentials)} ${currency}.`,
    `Savings and investment goals receive ${formatAmount(totalGoalAllocated)} ${currency}${
      totalGoalNeed.gt(0) ? " based on your active goal deadlines." : " as a baseline savings reserve."
    }`,
    `Flexible spending receives ${formatAmount(totalDiscretionaryAllocated)} ${currency}${
      unallocated.gt(0)
        ? `, leaving a sensible unallocated cushion of ${formatAmount(unallocated)} ${currency}.`
        : "."
    }`,
  ];

  return {
    currency,
    expectedIncome: formatAmount(monthlyIncome),
    totalAllocated: formatAmount(totalAllocated),
    savingsTarget: formatAmount(totalGoalAllocated),
    unallocated: formatAmount(unallocated),
    rationale: rationaleParts.join(" "),
    categories: allocatedItems,
  };
}

/**
 * Deterministically rebalances unlocked category allocations to fit within `targetTotal`
 * while preserving every locked category's exact amount.
 */
export function rebalanceBudgetAllocations(params: {
  allocations: Record<string, string>;
  lockedIds: ReadonlySet<string>;
  targetTotal: string | number | Decimal;
  currency: Currency;
}): {
  allocations: Record<string, string>;
  lockedTotal: string;
  unlockedTotal: string;
  unallocated: string;
} {
  const targetDec = Decimal.max(new Decimal(0), toDecimal(params.targetTotal));
  const result: Record<string, string> = {};

  let lockedTotal = new Decimal(0);
  const unlockedEntries: Array<{ id: string; current: Decimal }> = [];

  for (const [id, raw] of Object.entries(params.allocations)) {
    const val = raw.trim() === "" ? new Decimal(0) : Decimal.max(new Decimal(0), toDecimal(raw));
    if (params.lockedIds.has(id)) {
      result[id] = formatAmount(val);
      lockedTotal = lockedTotal.plus(val);
    } else {
      unlockedEntries.push({ id, current: val });
    }
  }

  const remainingForUnlocked = Decimal.max(new Decimal(0), targetDec.minus(lockedTotal));
  let unlockedTotal = new Decimal(0);

  if (unlockedEntries.length > 0 && remainingForUnlocked.gt(0)) {
    const currentUnlockedSum = unlockedEntries.reduce(
      (acc, entry) => acc.plus(entry.current),
      new Decimal(0)
    );

    const activeUnlocked =
      currentUnlockedSum.gt(0)
        ? unlockedEntries.filter((e) => e.current.gt(0))
        : unlockedEntries;

    for (const entry of unlockedEntries) {
      if (currentUnlockedSum.gt(0) && entry.current.isZero()) {
        result[entry.id] = "0.00";
        continue;
      }

      const share = currentUnlockedSum.gt(0)
        ? entry.current.div(currentUnlockedSum)
        : new Decimal(1).div(activeUnlocked.length);

      const rawProposed = remainingForUnlocked.mul(share);
      let candidate = roundToSensibleStep(rawProposed, params.currency);

      // Strictly respect remaining ceiling so total never exceeds targetTotal
      const headroom = Decimal.max(new Decimal(0), remainingForUnlocked.minus(unlockedTotal));
      if (candidate.gt(headroom)) {
        candidate = headroom;
      }

      result[entry.id] = formatAmount(candidate);
      unlockedTotal = unlockedTotal.plus(candidate);
    }
  } else {
    for (const entry of unlockedEntries) {
      result[entry.id] = "0.00";
    }
  }

  const finalTotal = lockedTotal.plus(unlockedTotal);
  const unallocated = Decimal.max(new Decimal(0), targetDec.minus(finalTotal));

  return {
    allocations: result,
    lockedTotal: formatAmount(lockedTotal),
    unlockedTotal: formatAmount(unlockedTotal),
    unallocated: formatAmount(unallocated),
  };
}

export type BudgetVsActualCategoryRow = {
  categoryId: string;
  categoryName: string;
  isEssential: boolean;
  allocated: string;
  actual: string;
  remaining: string;
  percentUsed: string;
  isOverBudget: boolean;
};

export type BudgetVsActualSummary = {
  budgetId: string;
  year: number;
  month: number;
  currency: Currency;
  expectedIncome: string;
  totalAllocated: string;
  totalActualSpending: string;
  totalRemaining: string;
  savingsTarget: string;
  rationale: string;
  categories: BudgetVsActualCategoryRow[];
};

/**
 * Pure comparison between a stored monthly Budget and actual net category spending
 * (EXPENSE minus REFUND) for that same month and currency.
 */
export function computeBudgetVsActual(
  budget: {
    id: string;
    year: number;
    month: number;
    currency: Currency;
    expectedIncome: string;
    totalAllocated: string;
    savingsTarget: string;
    rationale: string;
    categories: Array<{
      categoryId: string;
      categoryName: string;
      allocated: string;
      isEssential: boolean;
    }>;
  },
  actualByCategoryId: Record<string, string>
): BudgetVsActualSummary {
  let totalActual = new Decimal(0);

  const categoryRows: BudgetVsActualCategoryRow[] = budget.categories.map((cat) => {
    const allocatedDec = toDecimal(cat.allocated);
    const actualDec = Decimal.max(
      new Decimal(0),
      toDecimal(actualByCategoryId[cat.categoryId] ?? "0")
    );
    totalActual = totalActual.plus(actualDec);

    const remainingDec = allocatedDec.minus(actualDec);
    const percentDec = allocatedDec.gt(0)
      ? actualDec.div(allocatedDec).mul(100)
      : actualDec.gt(0)
      ? new Decimal(100)
      : new Decimal(0);

    return {
      categoryId: cat.categoryId,
      categoryName: cat.categoryName,
      isEssential: cat.isEssential,
      allocated: formatAmount(allocatedDec),
      actual: formatAmount(actualDec),
      remaining: formatAmount(remainingDec),
      percentUsed: formatAmount(percentDec),
      isOverBudget: actualDec.gt(allocatedDec),
    };
  });

  const totalAllocatedDec = toDecimal(budget.totalAllocated);
  const totalRemainingDec = totalAllocatedDec.minus(totalActual);

  return {
    budgetId: budget.id,
    year: budget.year,
    month: budget.month,
    currency: budget.currency,
    expectedIncome: formatAmount(toDecimal(budget.expectedIncome)),
    totalAllocated: formatAmount(totalAllocatedDec),
    totalActualSpending: formatAmount(totalActual),
    totalRemaining: formatAmount(totalRemainingDec),
    savingsTarget: formatAmount(toDecimal(budget.savingsTarget)),
    rationale: budget.rationale,
    categories: categoryRows,
  };
}

export interface BudgetHealthSummary {
  unallocatedBuffer: string;
  overIncomeAmount: string;
  isOverIncomeAllocated: boolean;
  onTrackCount: number;
  exactMatchCount: number;
  nearingLimitCount: number;
  overBudgetCount: number;
  overBudgetTotal: string;
  underBudgetCushionTotal: string;
  attentionCategoryIds: string[];
  onTrackCategoryIds: string[];
}

/**
 * Pure deterministic summary of pre-spend buffer headroom and spending health
 * ("where money is spent right vs. where it needs attention").
 */
export function summarizeBudgetHealth(budget: BudgetVsActualSummary): BudgetHealthSummary {
  const expectedDec = toDecimal(budget.expectedIncome);
  const allocatedDec = toDecimal(budget.totalAllocated);

  const rawBuffer = expectedDec.minus(allocatedDec);
  const isOverIncomeAllocated = expectedDec.gt(0) && rawBuffer.isNegative();
  const unallocatedBuffer = rawBuffer.gt(0) ? rawBuffer : new Decimal(0);
  const overIncomeAmount = isOverIncomeAllocated ? rawBuffer.abs() : new Decimal(0);

  let onTrackCount = 0;
  let exactMatchCount = 0;
  let nearingLimitCount = 0;
  let overBudgetCount = 0;
  let overBudgetTotal = new Decimal(0);
  let underBudgetCushionTotal = new Decimal(0);
  const attentionCategoryIds: string[] = [];
  const onTrackCategoryIds: string[] = [];

  for (const cat of budget.categories) {
    const alloc = toDecimal(cat.allocated);
    const remaining = toDecimal(cat.remaining);
    const pct = toDecimal(cat.percentUsed);
    const isExact = alloc.gt(0) && remaining.abs().lt("0.005");

    if (cat.isOverBudget) {
      overBudgetCount += 1;
      overBudgetTotal = overBudgetTotal.plus(remaining.abs());
      attentionCategoryIds.push(cat.categoryId);
    } else if (isExact) {
      exactMatchCount += 1;
      onTrackCategoryIds.push(cat.categoryId);
    } else if (alloc.gt(0) && pct.gte(85)) {
      nearingLimitCount += 1;
      underBudgetCushionTotal = underBudgetCushionTotal.plus(Decimal.max(new Decimal(0), remaining));
      attentionCategoryIds.push(cat.categoryId);
    } else {
      onTrackCount += 1;
      underBudgetCushionTotal = underBudgetCushionTotal.plus(Decimal.max(new Decimal(0), remaining));
      onTrackCategoryIds.push(cat.categoryId);
    }
  }

  return {
    unallocatedBuffer: formatAmount(unallocatedBuffer),
    overIncomeAmount: formatAmount(overIncomeAmount),
    isOverIncomeAllocated,
    onTrackCount,
    exactMatchCount,
    nearingLimitCount,
    overBudgetCount,
    overBudgetTotal: formatAmount(overBudgetTotal),
    underBudgetCushionTotal: formatAmount(underBudgetCushionTotal),
    attentionCategoryIds,
    onTrackCategoryIds,
  };
}
