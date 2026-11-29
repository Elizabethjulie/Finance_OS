import Decimal from "decimal.js";
import type { Currency } from "@/lib/generated/prisma/client";
import { formatAmount, toDecimal } from "./money";

export const SUPPORTED_FX_CURRENCIES: readonly Currency[] = ["KES", "EUR", "USD", "GBP"] as const;

export interface CurrencyConversionBreakdownItem {
  currency: Currency;
  nativeAmount: string;
  convertedAmount: string;
  /** Exchange rate expressed as: 1 unit of `currency` = `rateToTarget` units of `targetCurrency` */
  rateToTarget: string;
}

export interface ConsolidatedPortfolioResult {
  targetCurrency: Currency;
  totalConsolidated: string;
  breakdown: CurrencyConversionBreakdownItem[];
  missingCurrencies: Currency[];
}

/**
 * Deterministically converts an amount using a given exchange rate via Decimal.js.
 * Rounds to 2 decimal places using Decimal's standard rounding.
 */
export function convertAmountWithRate(
  amount: string | number | Decimal,
  rate: string | number | Decimal
): string {
  const amtDec = toDecimal(amount);
  const rateDec = toDecimal(rate);
  if (rateDec.lte(0)) {
    throw new Error("Exchange rate must be greater than zero.");
  }
  return formatAmount(amtDec.times(rateDec));
}

/**
 * Computes a consolidated portfolio estimate in `targetCurrency` from isolated
 * per-currency balances using live market rates fetched for `targetCurrency`.
 *
 * `ratesFromTargetBase` maps each currency C to how many units of C equal 1 unit of `targetCurrency`
 * (the exact shape returned by `GET /v6/latest/{targetCurrency}`).
 * Therefore, 1 unit of currency C = (1 / ratesFromTargetBase[C]) units of `targetCurrency`.
 */
export function computeConsolidatedPortfolio(
  balancesByCurrency: Partial<Record<Currency, string | number | Decimal>>,
  targetCurrency: Currency,
  ratesFromTargetBase: Partial<Record<Currency, number | string>>
): ConsolidatedPortfolioResult {
  let total = new Decimal(0);
  const breakdown: CurrencyConversionBreakdownItem[] = [];
  const missingCurrencies: Currency[] = [];

  for (const currency of SUPPORTED_FX_CURRENCIES) {
    const rawBalance = balancesByCurrency[currency];
    if (rawBalance === undefined || rawBalance === null) continue;

    const nativeDec = toDecimal(rawBalance);
    if (nativeDec.isZero() && currency !== targetCurrency) {
      continue;
    }

    if (currency === targetCurrency) {
      total = total.plus(nativeDec);
      breakdown.push({
        currency,
        nativeAmount: formatAmount(nativeDec),
        convertedAmount: formatAmount(nativeDec),
        rateToTarget: "1.0000",
      });
      continue;
    }

    const baseToSource = ratesFromTargetBase[currency];
    if (baseToSource === undefined || baseToSource === null) {
      missingCurrencies.push(currency);
      continue;
    }

    const baseToSourceDec = toDecimal(baseToSource);
    if (baseToSourceDec.lte(0)) {
      missingCurrencies.push(currency);
      continue;
    }

    // 1 sourceCurrency = (1 / baseToSource) targetCurrency
    const rateToTargetDec = new Decimal(1).div(baseToSourceDec);
    const convertedDec = nativeDec.times(rateToTargetDec);
    const roundedConverted = toDecimal(formatAmount(convertedDec));

    total = total.plus(roundedConverted);
    breakdown.push({
      currency,
      nativeAmount: formatAmount(nativeDec),
      convertedAmount: formatAmount(roundedConverted),
      rateToTarget: rateToTargetDec.toFixed(4),
    });
  }

  return {
    targetCurrency,
    totalConsolidated: formatAmount(total),
    breakdown,
    missingCurrencies,
  };
}
