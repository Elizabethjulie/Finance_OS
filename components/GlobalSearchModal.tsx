"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LuSearch,
  LuX,
  LuReceipt,
  LuWallet,
  LuTarget,
  LuTag,
  LuArrowRight,
  LuArrowLeftRight,
  LuRefreshCw,
  LuSparkles,
  LuLayoutDashboard,
  LuSlidersHorizontal,
  LuSettings,
} from "react-icons/lu";
import { formatMoneyWithCurrency } from "@/lib/finance/money";
import { useLanguage } from "@/lib/i18n/LanguageContext";

interface SearchResponse {
  transactions: Array<{
    id: string;
    description: string;
    amount: string;
    currency: string;
    type: string;
    date: string;
    accountName: string;
    categoryName: string | null;
  }>;
  accounts: Array<{
    id: string;
    name: string;
    type: string;
    currency: string;
  }>;
  goals: Array<{
    id: string;
    name: string;
    type: string;
    currency: string;
    targetAmount: string;
    targetDate: string;
  }>;
  categories: Array<{
    id: string;
    name: string;
    isDefault: boolean;
  }>;
}

export interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFxConverter?: () => void;
}

const WORKSPACE_SHORTCUTS = [
  { label: "Executive Overview", href: "/dashboard", icon: LuLayoutDashboard, hint: "Balance sheet & cash flow" },
  { label: "Accounts & Wallets", href: "/dashboard/accounts", icon: LuWallet, hint: "Bank, M-Pesa, MMF & cash" },
  { label: "Transactions Ledger", href: "/dashboard/transactions", icon: LuReceipt, hint: "Search, filter & edit entries" },
  { label: "Budget Planner V2", href: "/dashboard/budgets", icon: LuSlidersHorizontal, hint: "Envelopes, profiles & sliders" },
  { label: "Goals & Milestones", href: "/dashboard/goals", icon: LuTarget, hint: "Emergency fund & pacing" },
  { label: "Monthly AI Insights", href: "/dashboard/insights", icon: LuSparkles, hint: "Verified ledger audits" },
  { label: "Profile & Settings", href: "/dashboard/settings", icon: LuSettings, hint: "Account info, currency & password" },
] as const;

export function GlobalSearchModal({
  isOpen,
  onClose,
  onOpenFxConverter,
}: GlobalSearchModalProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const searchInputId = useId();

  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync native <dialog>
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
      setTimeout(() => inputRef.current?.focus(), 0);
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Light-dismiss fallback for browsers without <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === "undefined") return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setResults(null);
      setError(null);
    }
  }, [isOpen]);

  // Live debounced search against /api/search
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setIsLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Search failed");
        }
        setResults(data as SearchResponse);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to complete search.");
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, query]);

  function handleDialogClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose();
  }

  function navigateTo(href: string) {
    dialogRef.current?.close();
    router.push(href);
  }

  const totalCount = results
    ? results.transactions.length +
      results.accounts.length +
      results.goals.length +
      results.categories.length
    : 0;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={handleDialogClose}
      className="m-auto mt-16 w-[min(38rem,calc(100vw-2rem))] max-h-[min(36rem,calc(100dvh-6rem))] overflow-hidden rounded-2xl border border-[#E5EBE8] bg-white p-0 text-slate-800 shadow-2xl"
    >
      <div className="flex flex-col max-h-[min(36rem,calc(100dvh-6rem))]">
        <h1 id={headingId} className="visually-hidden">
          Search Finance OS
        </h1>

        {/* Semantic Search Input Bar */}
        <search className="border-b border-slate-100 px-4 py-3 flex items-center gap-3">
          <LuSearch className="w-4 h-4 text-[#0F5147] shrink-0" aria-hidden="true" />
          <label htmlFor={searchInputId} className="visually-hidden">
            Search transactions, accounts, goals, or categories
          </label>
          <input
            ref={inputRef}
            id={searchInputId}
            type="search"
            autoFocus
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search.placeholder}
            className="flex-1 bg-transparent text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-h-[36px]"
          />
          {isLoading && (
            <LuRefreshCw className="w-4 h-4 text-[#0F5147] animate-spin shrink-0" aria-hidden="true" />
          )}
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close search"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <LuX className="w-4 h-4" aria-hidden="true" />
          </button>
        </search>

        {/* Results or Quick Navigation */}
        <div
          role="status"
          aria-live="polite"
          className="flex-1 overflow-y-auto p-3 space-y-4"
        >
          {error && (
            <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          {!query.trim() ? (
            <div className="space-y-2">
              <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t.search.quickJump}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {WORKSPACE_SHORTCUTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => navigateTo(item.href)}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-[#F0F9F6] transition-colors cursor-pointer group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 group-hover:text-[#0F5147]">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">{item.hint}</div>
                      </div>
                      <LuArrowRight
                        className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#0F5147]"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              {onOpenFxConverter && (
                <button
                  type="button"
                  onClick={() => {
                    dialogRef.current?.close();
                    onOpenFxConverter();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border border-[#D1EFE6] bg-[#F0F9F6]/70 hover:bg-[#E8F5F1] text-xs font-semibold text-[#0F5147] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <LuArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                    <span>{t.search.openFxConverter}</span>
                  </span>
                  <LuArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : results && totalCount === 0 && !isLoading ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-slate-700">
                No matches for &ldquo;{query.trim()}&rdquo;
              </p>
              <p className="text-xs text-slate-400">
                Try searching by transaction description, account name, goal title, or category.
              </p>
            </div>
          ) : results ? (
            <div className="space-y-4">
              {/* Transactions */}
              {results.transactions.length > 0 && (
                <div>
                  <div className="px-2 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Transactions ({results.transactions.length})
                  </div>
                  <div className="space-y-1">
                    {results.transactions.map((tx) => (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() =>
                          navigateTo(`/dashboard/transactions?currency=${tx.currency}`)
                        }
                        className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-[#F0F9F6] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                            <LuReceipt className="w-3.5 h-3.5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {tx.description}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {tx.accountName}
                              {tx.categoryName ? ` • ${tx.categoryName}` : ""} &bull;{" "}
                              {new Date(tx.date).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold shrink-0 ${
                            tx.type === "INCOME" ? "text-[#0F5147]" : "text-slate-800"
                          }`}
                        >
                          {tx.type === "INCOME" ? "+" : tx.type === "TRANSFER" ? "↔ " : "-"}
                          {formatMoneyWithCurrency(tx.amount, tx.currency)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Accounts */}
              {results.accounts.length > 0 && (
                <div>
                  <div className="px-2 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Accounts ({results.accounts.length})
                  </div>
                  <div className="space-y-1">
                    {results.accounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => navigateTo("/dashboard/accounts")}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-[#F0F9F6] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center shrink-0">
                            <LuWallet className="w-3.5 h-3.5" aria-hidden="true" />
                          </div>
                          <span className="text-xs font-semibold text-slate-900">{acc.name}</span>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {acc.type} &bull; {acc.currency}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Goals */}
              {results.goals.length > 0 && (
                <div>
                  <div className="px-2 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Goals ({results.goals.length})
                  </div>
                  <div className="space-y-1">
                    {results.goals.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => navigateTo(`/dashboard/goals?currency=${g.currency}`)}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-[#F0F9F6] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                            <LuTarget className="w-3.5 h-3.5" aria-hidden="true" />
                          </div>
                          <span className="text-xs font-semibold text-slate-900">{g.name}</span>
                        </div>
                        <span className="text-xs font-bold text-[#0F5147]">
                          Target {formatMoneyWithCurrency(g.targetAmount, g.currency)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Categories */}
              {results.categories.length > 0 && (
                <div>
                  <div className="px-2 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Categories ({results.categories.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {results.categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => navigateTo("/dashboard/budgets")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 hover:bg-[#E8F5F1] hover:text-[#0F5147] text-slate-700 transition-colors cursor-pointer"
                      >
                        <LuTag className="w-3 h-3" aria-hidden="true" />
                        <span>{cat.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#F8FAF9] border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
          <span>Live search across your PostgreSQL ledger</span>
          <span>Press Esc to close</span>
        </div>
      </div>
    </dialog>
  );
}
