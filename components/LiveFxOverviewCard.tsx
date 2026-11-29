"use client";

import React, { useEffect, useState, useMemo } from "react";
import Decimal from "decimal.js";
import {
  LuArrowLeftRight,
  LuGlobe,
  LuRefreshCw,
  LuClock,
  LuCircleAlert,
  LuShieldCheck,
} from "react-icons/lu";
import type { Currency } from "@/lib/generated/prisma/client";
import { formatMoneyWithCurrency } from "@/lib/finance/money";
import {
  computeConsolidatedPortfolio,
  SUPPORTED_FX_CURRENCIES,
} from "@/lib/finance/fx";

interface LiveRatesPayload {
  base: Currency;
  rates: Partial<Record<Currency, number>>;
  source: string;
  timestamp: string;
}

export interface LiveFxOverviewCardProps {
  baseCurrency: Currency;
  balancesByCurrency: Partial<Record<Currency, string>>;
  onOpenConverter: (from: Currency, to: Currency, amount?: string) => void;
}

export function LiveFxOverviewCard({
  baseCurrency,
  balancesByCurrency,
  onOpenConverter,
}: LiveFxOverviewCardProps) {
  const [payload, setPayload] = useState<LiveRatesPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    fetch(`/api/fx/rate?base=${encodeURIComponent(baseCurrency)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        setPayload(data as LiveRatesPayload);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Live exchange rates unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [baseCurrency, refreshTick]);

  // Currencies with non-zero balances
  const activeCurrencies = useMemo(() => {
    return SUPPORTED_FX_CURRENCIES.filter((curr) => {
      const raw = balancesByCurrency[curr];
      if (!raw) return false;
      try {
        return !new Decimal(raw).isZero();
      } catch {
        return false;
      }
    });
  }, [balancesByCurrency]);

  const hasMultipleCurrencies =
    activeCurrencies.length > 1 ||
    (activeCurrencies.length === 1 && activeCurrencies[0] !== baseCurrency);

  const consolidated = useMemo(() => {
    if (!payload) return null;
    return computeConsolidatedPortfolio(balancesByCurrency, baseCurrency, payload.rates);
  }, [balancesByCurrency, baseCurrency, payload]);

  const referenceCurrencies = SUPPORTED_FX_CURRENCIES.filter((c) => c !== baseCurrency);

  const formattedUpdatedAt = payload?.timestamp
    ? new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        month: "short",
        day: "numeric",
      }).format(new Date(payload.timestamp))
    : null;

  return (
    <section
      aria-label="Live Foreign Exchange Rates and Multi-Currency Overview"
      className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs hover:shadow-sm transition-shadow space-y-5"
    >
      {/* Top Row: Title, Source Badge & Converter CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-7 h-7 rounded-lg bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center shrink-0">
              <LuGlobe className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-xs font-bold text-slate-900 tracking-wider uppercase">
              Live FX Rates &amp; Multi-Currency Desk
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-[#0F5147] border border-emerald-200/70">
              <LuShieldCheck className="w-3 h-3" aria-hidden="true" />
              Isolated Ledgers
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Real-time market reference rates against your{" "}
            <span className="font-semibold text-slate-700">{baseCurrency}</span> workspace baseline.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            disabled={isLoading}
            aria-label="Refresh live exchange rates"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors cursor-pointer disabled:opacity-50"
          >
            <LuRefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#0F5147]" : ""}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenConverter(baseCurrency === "KES" ? "USD" : "KES", baseCurrency, "100")
            }
            className="inline-flex items-center gap-1.5 bg-[#0F5147] hover:bg-[#0C433A] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer whitespace-nowrap"
          >
            <LuArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open Converter</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-800"
        >
          <div className="flex items-center gap-2">
            <LuCircleAlert className="w-4 h-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>Live FX feed unavailable ({error}). Native account balances remain unaffected.</span>
          </div>
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="font-semibold underline hover:text-rose-950 shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Consolidated Multi-Currency Net Worth Estimate (shown when user holds foreign currencies) */}
      {hasMultipleCurrencies && consolidated && (
        <div className="rounded-xl bg-[#F0F9F6] border border-[#D1EFE6] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5147]">
                Estimated Consolidated Portfolio ({baseCurrency})
              </span>
              <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
                {formatMoneyWithCurrency(consolidated.totalConsolidated, baseCurrency)}
              </div>
            </div>
            <span className="text-[11px] text-slate-500">
              Live market estimate &bull; native currency ledgers are never blended
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#D1EFE6]">
            {consolidated.breakdown.map((item) => (
              <div
                key={item.currency}
                className="rounded-lg bg-white/80 border border-[#D1EFE6]/80 px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">{item.currency}</span>
                  <span className="text-[10px] font-medium text-slate-400">
                    {item.currency === baseCurrency
                      ? "Base (1:1)"
                      : `1 ${item.currency} = ${item.rateToTarget} ${baseCurrency}`}
                  </span>
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {formatMoneyWithCurrency(item.nativeAmount, item.currency)}
                </div>
                {item.currency !== baseCurrency && (
                  <div className="text-[11px] text-[#0F5147] font-medium">
                    &asymp; {formatMoneyWithCurrency(item.convertedAmount, baseCurrency)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Reference Rate Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {referenceCurrencies.map((curr) => {
          const baseToCurr = payload?.rates?.[curr];
          let unitInBase: string | null = null;
          let inverseDisplay: string | null = null;

          if (baseToCurr && baseToCurr > 0) {
            try {
              const rateDec = new Decimal(baseToCurr);
              const invDec = new Decimal(1).div(rateDec);
              unitInBase = invDec.toFixed(2);
              inverseDisplay = rateDec.toFixed(4);
            } catch {
              unitInBase = null;
            }
          }

          return (
            <button
              key={curr}
              type="button"
              onClick={() => onOpenConverter(curr, baseCurrency, "100")}
              className="group text-left rounded-xl border border-[#E5EBE8] bg-[#F8FAF9]/70 hover:bg-[#F0F9F6] hover:border-[#0F5147]/30 px-4 py-3 transition-all cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5147]"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>
                  1 {curr} &rarr; {baseCurrency}
                </span>
                <span className="text-[#0F5147] opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-0.5 text-[10px]">
                  Convert &rarr;
                </span>
              </div>

              <div className="mt-1 text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                {isLoading && !unitInBase ? (
                  <span className="inline-block h-5 w-24 rounded bg-slate-200/80 animate-pulse" />
                ) : unitInBase ? (
                  formatMoneyWithCurrency(unitInBase, baseCurrency)
                ) : (
                  <span className="text-xs font-medium text-slate-400">Unavailable</span>
                )}
              </div>

              <div className="mt-1 text-[10px] text-slate-400">
                {inverseDisplay
                  ? `1 ${baseCurrency} = ${inverseDisplay} ${curr}`
                  : "Click to open converter"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Attribution Footer */}
      {payload && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 pt-1">
          <span>Source: {payload.source} (cached up to 1 hr)</span>
          {formattedUpdatedAt && (
            <span className="inline-flex items-center gap-1">
              <LuClock className="w-3 h-3" aria-hidden="true" />
              Updated {formattedUpdatedAt}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
