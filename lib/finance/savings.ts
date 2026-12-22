import Decimal from "decimal.js";
import type { AccountType, Currency } from "@/lib/generated/prisma/client";
import { formatAmount, toDecimal } from "./money";

const SAVINGS_ACCOUNT_TYPES = new Set<AccountType>(["SAVINGS", "MMF", "INVESTMENT"]);

export interface SavingsAccountInput {
  id: string;
  type: AccountType;
  currency: Currency;
  balance: string;
}

export interface SavingsGoalInput {
  goalId: string;
  currency: Currency;
  startingAmount: string;
}

export interface SavingsGoalContributionInput {
  goalId: string;
  amount: string;
  currency: Currency;
  transactionId: string | null;
}

export interface SavingsLinkedTxInput {
  id: string;
  accountId: string;
  transferAccountId: string | null;
}

export interface UnifiedSavingsResult {
  currency: Currency;
  /** Combined total of Savings/MMF/Investment accounts + unlinked Goal savings */
  total: string;
  /** Total held across SAVINGS, MMF, and INVESTMENT accounts/apps */
  accountsTotal: string;
  /** Total tracked in Goals that isn't already double-counted in a savings account */
  goalsTotal: string;
  accountCount: number;
  goalCount: number;
}

/**
 * Deterministically computes combined Savings & Investments in `currency` across:
 *   1. All active SAVINGS, MMF (savings apps), and INVESTMENT accounts in `currency`.
 *   2. Active Goals in `currency` (startingAmount + unlinked contributions).
 *
 * Double-counting guard: if a GoalContribution links to a transaction whose source
 * or destination account is already one of the user's SAVINGS/MMF/INVESTMENT accounts,
 * that contribution is NOT added a second time.
 */
export function computeTotalSavingsAndInvestments(input: {
  currency: Currency;
  accounts: SavingsAccountInput[];
  goals: SavingsGoalInput[];
  contributions: SavingsGoalContributionInput[];
  transactions?: SavingsLinkedTxInput[];
}): UnifiedSavingsResult {
  const { currency, accounts, goals, contributions, transactions = [] } = input;

  const savingsAccounts = accounts.filter(
    (a) => a.currency === currency && SAVINGS_ACCOUNT_TYPES.has(a.type)
  );
  const savingsAccountIds = new Set(savingsAccounts.map((a) => a.id));

  let accountsTotal = new Decimal(0);
  for (const acct of savingsAccounts) {
    accountsTotal = accountsTotal.plus(toDecimal(acct.balance));
  }

  const txMap = new Map<string, SavingsLinkedTxInput>();
  for (const tx of transactions) {
    txMap.set(tx.id, tx);
  }

  const currencyGoals = goals.filter((g) => g.currency === currency);
  const currencyGoalIds = new Set(currencyGoals.map((g) => g.goalId));

  let goalsTotal = new Decimal(0);
  for (const goal of currencyGoals) {
    goalsTotal = goalsTotal.plus(Decimal.max(new Decimal(0), toDecimal(goal.startingAmount)));
  }

  for (const contrib of contributions) {
    if (contrib.currency !== currency || !currencyGoalIds.has(contrib.goalId)) {
      continue;
    }

    // Prevent double-counting when contribution is linked to a transaction touching a savings/MMF/investment account
    if (contrib.transactionId) {
      const linkedTx = txMap.get(contrib.transactionId);
      if (
        linkedTx &&
        (savingsAccountIds.has(linkedTx.accountId) ||
          (linkedTx.transferAccountId !== null &&
            savingsAccountIds.has(linkedTx.transferAccountId)))
      ) {
        continue;
      }
    }

    goalsTotal = goalsTotal.plus(Decimal.max(new Decimal(0), toDecimal(contrib.amount)));
  }

  const total = accountsTotal.plus(goalsTotal);

  return {
    currency,
    total: formatAmount(total),
    accountsTotal: formatAmount(accountsTotal),
    goalsTotal: formatAmount(goalsTotal),
    accountCount: savingsAccounts.length,
    goalCount: currencyGoals.length,
  };
}
