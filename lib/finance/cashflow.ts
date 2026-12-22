import Decimal from "decimal.js";
import type { Currency, TxRow } from "./balance";
import { formatAmount, toDecimal } from "./money";

export type CashflowTxRow = TxRow & {
  date: Date;
};

export type CurrencyCashflow = {
  currency: Currency;
  income: string;      // sum of INCOME
  spending: string;    // EXPENSE minus REFUND (refunds offset spending, they are NOT income)
  invested: string;    // sum of INVESTMENT_CONTRIBUTION
  netCashFlow: string; // income - spending - invested
};

export interface MonthlyCashFlowView {
  /** Logged INCOME transactions for the current month */
  loggedIncome: string;
  /** Recurring monthly baseline normalized in the same currency */
  baselineIncome: string;
  /** True when no INCOME transactions are logged yet this month and baseline > 0 */
  usingBaselineIncome: boolean;
  /** Effective income used for intuitive remaining calculation (logged, or baseline fallback) */
  effectiveIncome: string;
  /** Combined monthly outflows (spending + investments) */
  totalOutflows: string;
  /** Money remaining this month: effectiveIncome - totalOutflows */
  netRemaining: string;
  /** Pure ledger net cashflow (loggedIncome - totalOutflows) for audit transparency */
  actualLedgerNet: string;
}

/**
 * Produces an intuitive, zero-ambiguity monthly cash flow breakdown for the dashboard.
 * When a user has configured a Recurring Income Baseline (e.g. 30,000 KES salary)
 * but has not yet logged an explicit monthly payday transaction, compares their
 * monthly outflows against their recurring baseline and explicitly flags
 * `usingBaselineIncome: true` so the user understands what's left vs. what's spent.
 */
export function computeMonthlyCashFlowView(input: {
  loggedIncome: string;
  loggedSpending: string;
  loggedInvested?: string;
  recurringMonthlyBaseline: string;
}): MonthlyCashFlowView {
  const loggedInDec = toDecimal(input.loggedIncome || "0");
  const baselineDec = Decimal.max(new Decimal(0), toDecimal(input.recurringMonthlyBaseline || "0"));
  const spendingDec = Decimal.max(new Decimal(0), toDecimal(input.loggedSpending || "0"));
  const investedDec = Decimal.max(new Decimal(0), toDecimal(input.loggedInvested || "0"));

  const totalOutflowsDec = spendingDec.plus(investedDec);
  const usingBaselineIncome = loggedInDec.isZero() && baselineDec.gt(0);
  const effectiveIncomeDec = usingBaselineIncome ? baselineDec : loggedInDec;

  const netRemainingDec = effectiveIncomeDec.minus(totalOutflowsDec);
  const actualLedgerNetDec = loggedInDec.minus(totalOutflowsDec);

  return {
    loggedIncome: formatAmount(loggedInDec),
    baselineIncome: formatAmount(baselineDec),
    usingBaselineIncome,
    effectiveIncome: formatAmount(effectiveIncomeDec),
    totalOutflows: formatAmount(totalOutflowsDec),
    netRemaining: formatAmount(netRemainingDec),
    actualLedgerNet: formatAmount(actualLedgerNetDec),
  };
}

type MutableBuckets = {
  income: Decimal;
  expense: Decimal;
  refund: Decimal;
  invested: Decimal;
};

const CURRENCY_ORDER: Currency[] = ["KES", "EUR", "GBP", "USD"];

/**
 * Computes monthly/period cashflow totals grouped by currency for rows within `[start, end)`.
 *
 * Rules:
 * - Only rows with `deletedAt === null` and `date >= range.start && date < range.end` count.
 * - `TRANSFER` rows are excluded entirely (moving money between own accounts is neither income nor spending).
 * - `WITHDRAWAL` rows are excluded from income/spending/invested totals in this version
 *   (a withdrawal changes account balances only, e.g. ATM cash withdrawal, rather than being
 *   categorized spending or investment).
 * - `REFUND` offsets `EXPENSE` (`spending = EXPENSE - REFUND`) and is never counted as `INCOME`.
 * - Totals are strictly grouped per currency; currencies are never summed together.
 */
export function computeCashflow(
  rows: CashflowTxRow[],
  range: { start: Date; end: Date },
  seedCurrencies: Currency[] = []
): CurrencyCashflow[] {
  const startMs = range.start.getTime();
  const endMs = range.end.getTime();

  const buckets = new Map<Currency, MutableBuckets>();

  const ensureBucket = (currency: Currency): MutableBuckets => {
    let b = buckets.get(currency);
    if (!b) {
      b = {
        income: new Decimal(0),
        expense: new Decimal(0),
        refund: new Decimal(0),
        invested: new Decimal(0),
      };
      buckets.set(currency, b);
    }
    return b;
  };

  for (const c of seedCurrencies) {
    ensureBucket(c);
  }

  for (const row of rows) {
    if (row.deletedAt !== null) {
      continue;
    }

    const txMs = row.date.getTime();
    if (txMs < startMs || txMs >= endMs) {
      continue;
    }

    // Transfers and withdrawals do not count toward income, spending, or invested cashflow
    if (row.type === "TRANSFER" || row.type === "WITHDRAWAL") {
      continue;
    }

    const amount = toDecimal(row.amount);
    const bucket = ensureBucket(row.currency);

    switch (row.type) {
      case "INCOME":
        bucket.income = bucket.income.plus(amount);
        break;
      case "EXPENSE":
        bucket.expense = bucket.expense.plus(amount);
        break;
      case "REFUND":
        bucket.refund = bucket.refund.plus(amount);
        break;
      case "INVESTMENT_CONTRIBUTION":
        bucket.invested = bucket.invested.plus(amount);
        break;
    }
  }

  const results: CurrencyCashflow[] = [];

  for (const currency of CURRENCY_ORDER) {
    const b = buckets.get(currency);
    if (!b) continue;

    const spending = b.expense.minus(b.refund);
    const netCashFlow = b.income.minus(spending).minus(b.invested);

    results.push({
      currency,
      income: formatAmount(b.income),
      spending: formatAmount(spending),
      invested: formatAmount(b.invested),
      netCashFlow: formatAmount(netCashFlow),
    });
  }

  return results;
}

/**
 * Convenience helper returning a single currency's cashflow for `[start, end)`
 * (returns "0.00" across all fields when there are no matching transactions).
 */
export function computeCashflowForCurrency(
  rows: CashflowTxRow[],
  range: { start: Date; end: Date },
  currency: Currency
): CurrencyCashflow {
  const [entry] = computeCashflow(
    rows.filter((r) => r.currency === currency),
    range,
    [currency]
  );
  return entry;
}

