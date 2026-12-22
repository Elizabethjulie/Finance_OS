import { describe, expect, it } from "vitest";
import { computeTotalSavingsAndInvestments } from "@/lib/finance/savings";

describe("Phase 3: Unified Savings & Investments math (lib/finance/savings.ts)", () => {
  it("combines SAVINGS, MMF, and INVESTMENT accounts with active Goal savings strictly in target currency", () => {
    const result = computeTotalSavingsAndInvestments({
      currency: "KES",
      accounts: [
        { id: "acc_bank", type: "BANK", currency: "KES", balance: "50000.00" }, // excluded (checking)
        { id: "acc_sanlam", type: "MMF", currency: "KES", balance: "25000.00" },
        { id: "acc_etica", type: "MMF", currency: "KES", balance: "15000.00" },
        { id: "acc_sav", type: "SAVINGS", currency: "KES", balance: "10000.00" },
        { id: "acc_usd_mmf", type: "MMF", currency: "USD", balance: "500.00" }, // excluded (foreign currency)
      ],
      goals: [
        { goalId: "g_ef", currency: "KES", startingAmount: "5000.00" },
        { goalId: "g_eur", currency: "EUR", startingAmount: "200.00" }, // excluded (foreign currency)
      ],
      contributions: [
        { goalId: "g_ef", amount: "4000.00", currency: "KES", transactionId: null },
        { goalId: "g_eur", amount: "100.00", currency: "EUR", transactionId: null },
      ],
    });

    // Accounts/MMFs = 25000 + 15000 + 10000 = 50000.00 (3 accounts)
    // Goals = 5000 (starting) + 4000 (unlinked contrib) = 9000.00 (1 goal)
    // Combined Total = 59000.00
    expect(result.accountsTotal).toBe("50000.00");
    expect(result.goalsTotal).toBe("9000.00");
    expect(result.total).toBe("59000.00");
    expect(result.accountCount).toBe(3);
    expect(result.goalCount).toBe(1);
  });

  it("prevents double-counting when a goal contribution links to a transaction touching a savings/MMF account", () => {
    const result = computeTotalSavingsAndInvestments({
      currency: "KES",
      accounts: [
        { id: "acc_kcb", type: "BANK", currency: "KES", balance: "20000.00" },
        { id: "acc_mmf", type: "MMF", currency: "KES", balance: "30000.00" },
      ],
      goals: [{ goalId: "g_ef", currency: "KES", startingAmount: "2000.00" }],
      contributions: [
        // Linked to transfer into acc_mmf => already reflected in acc_mmf balance!
        { goalId: "g_ef", amount: "5000.00", currency: "KES", transactionId: "tx_mmf_transfer" },
        // Unlinked cash/manual contribution => should be counted!
        { goalId: "g_ef", amount: "3000.00", currency: "KES", transactionId: null },
      ],
      transactions: [
        { id: "tx_mmf_transfer", accountId: "acc_kcb", transferAccountId: "acc_mmf" },
      ],
    });

    // MMF account = 30000.00
    // Goal unlinked = 2000 (starting) + 3000 (unlinked) = 5000.00 (5000 linked transfer NOT double-counted)
    expect(result.accountsTotal).toBe("30000.00");
    expect(result.goalsTotal).toBe("5000.00");
    expect(result.total).toBe("35000.00");
  });
});
