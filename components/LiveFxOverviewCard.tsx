"use client";

import React, { useEffect, useState } from "react";
import Decimal from "decimal.js";
import { LuArrowLeftRight, LuGlobe, LuRefreshCw } from "react-icons/lu";
import type { Currency } from "@/lib/generated/prisma/client";
import { formatMoneyWithCurrency } from "@/lib/finance/money";
import { useLanguage } from "@/lib/i18n/LanguageContext";

interface LiveRatesPayload {
  base: Currency;
  rates: Partial<Record<Currency, number>>;
  source: string;
  timestamp: string;
}

export interface LiveFxOverviewCardProps {
  baseCurrency?: Currency;
  balancesByCurrency?: Partial<Record<Currency, string>>;
  onOpenConverter: (from: Currency, to: Currency, amount?: string) => void;
}

const COMPACT_PAIRS: readonly Currency[] = ["EUR", "USD", "GBP"];

/**
 * Sleek, single-row dashboard FX strip displaying live market rates for:
 *   1 EUR -> KES, 1 USD -> KES, and 1 GBP -> KES.
 * Clicking any rate pill opens the on-demand CurrencyConverterModal for that pair.
 */
export function LiveFxOverviewCard({
  onOpenConverter,
}: LiveFxOverviewCardProps) {
  const { t } = useLanguage();
  const [payload, setPayload] = useState<LiveRatesPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setHasError(false);

    fetch("/api/fx/rate?base=KES", { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        setPayload(data as LiveRatesPayload);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setHasError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [refreshTick]);

  return (
    <section
      aria-label={t.fx.ariaLabel}
      className="bg-white rounded-2xl border border-[#E5EBE8] px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3"
    >
      {/* Compact Label & 3 Rate Pills */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0F5147] pr-1">
          <LuGlobe className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.fx.liveFx}</span>
        </div>

        {hasError ? (
          <span className="text-xs text-slate-400">{t.fx.unavailable}</span>
        ) : (
          COMPACT_PAIRS.map((curr) => {
            const kesToCurr = payload?.rates?.[curr];
            let kesPerUnit: string | null = null;
            if (kesToCurr && kesToCurr > 0) {
              try {
                kesPerUnit = new Decimal(1).div(new Decimal(kesToCurr)).toFixed(2);
              } catch {
                kesPerUnit = null;
              }
            }

            return (
              <button
                key={curr}
                type="button"
                onClick={() => onOpenConverter(curr, "KES", "1")}
                title={`${curr} -> KES`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#E5EBE8] bg-[#F8FAF9] hover:bg-[#F0F9F6] hover:border-[#0F5147]/30 text-xs transition-colors cursor-pointer"
              >
                <span className="font-semibold text-slate-500">1 {curr}</span>
                <span className="text-slate-300">=</span>
                {isLoading && !kesPerUnit ? (
                  <span className="inline-block h-3.5 w-14 rounded bg-slate-200 animate-pulse" />
                ) : kesPerUnit ? (
                  <span className="font-bold text-slate-900">
                    {formatMoneyWithCurrency(kesPerUnit, "KES")}
                  </span>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Subtle Actions */}
      <div className="flex items-center gap-1.5 ml-auto">
        <button
          type="button"
          onClick={() => setRefreshTick((t) => t + 1)}
          disabled={isLoading}
          aria-label={t.fx.refreshAria}
          title={t.fx.refreshAria}
          className="p-1.5 rounded-full text-slate-400 hover:text-[#0F5147] hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
        >
          <LuRefreshCw
            className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#0F5147]" : ""}`}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={() => onOpenConverter("USD", "KES", "100")}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold text-[#0F5147] bg-[#F0F9F6] hover:bg-[#E8F5F1] border border-[#D1EFE6] transition-colors cursor-pointer"
        >
          <LuArrowLeftRight className="w-3 h-3" aria-hidden="true" />
          <span>{t.fx.convertCta}</span>
        </button>
      </div>
    </section>
  );
}
