import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeMonthlyCashFlowView } from "@/lib/finance/cashflow";

const {
  mockIncomeCreate,
  mockIncomeFindUnique,
  mockIncomeUpdate,
  mockIncomeDelete,
} = vi.hoisted(() => ({
  mockIncomeCreate: vi.fn(),
  mockIncomeFindUnique: vi.fn(),
  mockIncomeUpdate: vi.fn(),
  mockIncomeDelete: vi.fn(),
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    incomeSource: {
      create: mockIncomeCreate,
      findUnique: mockIncomeFindUnique,
      update: mockIncomeUpdate,
      delete: mockIncomeDelete,
    },
  },
}));

import {
  createIncomeSource,
  updateIncomeSource,
  deleteIncomeSource,
  IncomeSourceNotFoundError,
} from "@/services/income/income";

describe("Phase 2: Clear Monthly Cash Flow view (lib/finance/cashflow.ts)", () => {
  it("uses recurring monthly baseline when no payday INCOME transaction is logged yet", () => {
    const view = computeMonthlyCashFlowView({
      loggedIncome: "0.00",
      loggedSpending: "26300.00",
      loggedInvested: "0.00",
      recurringMonthlyBaseline: "30000.00",
    });

    expect(view.usingBaselineIncome).toBe(true);
    expect(view.effectiveIncome).toBe("30000.00");
    expect(view.totalOutflows).toBe("26300.00");
    expect(view.netRemaining).toBe("3700.00");
    expect(view.actualLedgerNet).toBe("-26300.00");
  });

  it("uses actual logged income once payday has been logged for the month", () => {
    const view = computeMonthlyCashFlowView({
      loggedIncome: "32000.00",
      loggedSpending: "26300.00",
      loggedInvested: "2000.00",
      recurringMonthlyBaseline: "30000.00",
    });

    expect(view.usingBaselineIncome).toBe(false);
    expect(view.effectiveIncome).toBe("32000.00");
    expect(view.totalOutflows).toBe("28300.00");
    expect(view.netRemaining).toBe("3700.00");
    expect(view.actualLedgerNet).toBe("3700.00");
  });

  it("honestly reports negative netRemaining when spending truly exceeds monthly income", () => {
    const view = computeMonthlyCashFlowView({
      loggedIncome: "0.00",
      loggedSpending: "35000.00",
      recurringMonthlyBaseline: "30000.00",
    });

    expect(view.usingBaselineIncome).toBe(true);
    expect(view.netRemaining).toBe("-5000.00");
  });
});

describe("Phase 2: Income Source CRUD service (services/income/income.ts)", () => {
  beforeEach(() => {
    mockIncomeCreate.mockReset();
    mockIncomeFindUnique.mockReset();
    mockIncomeUpdate.mockReset();
    mockIncomeDelete.mockReset();
  });

  it("creates an income source and maps WEEKLY cleanly to Prisma enum WEEEKLY", async () => {
    mockIncomeCreate.mockResolvedValueOnce({
      id: "inc_1",
      userId: "user_1",
      name: "Weekly Retainer",
      amount: "8000.00",
      currency: "KES",
      frequency: "WEEEKLY",
      isActive: true,
    });

    await createIncomeSource("user_1", {
      name: "Weekly Retainer",
      amount: "8000.00",
      currency: "KES",
      frequency: "WEEKLY",
    });

    expect(mockIncomeCreate).toHaveBeenCalledWith({
      data: {
        userId: "user_1",
        name: "Weekly Retainer",
        amount: "8000.00",
        currency: "KES",
        frequency: "WEEEKLY",
        isActive: true,
      },
    });
  });

  it("enforces user ownership on update and delete", async () => {
    mockIncomeFindUnique.mockResolvedValueOnce({ id: "inc_other", userId: "someone_else" });
    await expect(
      updateIncomeSource("user_1", "inc_other", { amount: "45000.00" })
    ).rejects.toBeInstanceOf(IncomeSourceNotFoundError);

    mockIncomeFindUnique.mockResolvedValueOnce({ id: "inc_mine", userId: "user_1" });
    mockIncomeDelete.mockResolvedValueOnce({ id: "inc_mine" });
    await deleteIncomeSource("user_1", "inc_mine");
    expect(mockIncomeDelete).toHaveBeenCalledWith({ where: { id: "inc_mine" } });
  });
});
