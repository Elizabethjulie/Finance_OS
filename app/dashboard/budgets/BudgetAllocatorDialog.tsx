"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Decimal from "decimal.js";
import {
  LuLock,
  LuLockOpen,
  LuScale,
  LuSettings2,
  LuSlidersHorizontal,
  LuSparkles,
  LuX,
  LuCircleAlert,
} from "react-icons/lu";
import type { Category, Currency } from "@/lib/generated/prisma/client";
import {
  BUDGET_PROFILE_CONFIGS,
  rebalanceBudgetAllocations,
  type BudgetProfile,
  type BudgetVsActualSummary,
} from "@/lib/finance/budget";
import { formatAmount, formatMoneyWithCurrency, getCurrencySymbol, toDecimal } from "@/lib/finance/money";

function useNativeDialog(dialogRef: React.RefObject<HTMLDialogElement>, isOpen: boolean) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [dialogRef, isOpen]);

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
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [dialogRef]);
}

/* -------------------------------------------------------------------------- */
/* Budget Generator V2 Dialog (Profiles + Fixed Living Categories)            */
/* -------------------------------------------------------------------------- */

const PROFILE_LIST: BudgetProfile[] = [
  "COMMUTER_BASELINE",
  "FAMILY_HOUSEHOLD",
  "FIXED_COST_LEAN",
  "CURRENCY_GLOBAL",
];

const FIXED_OBLIGATION_FIELDS = [
  { key: "rent", label: "Rent / Housing" },
  { key: "food", label: "Food / Groceries" },
  { key: "education", label: "Education" },
  { key: "family", label: "Family Support" },
] as const;

export interface BudgetGeneratorOptions {
  profile: BudgetProfile;
  includeFixedCategories: boolean;
  fixedObligations: Record<string, string>;
}

export function BudgetGeneratorDialog({
  isOpen,
  onClose,
  monthLabel,
  currency,
  isGenerating,
  onGenerate,
}: {
  isOpen: boolean;
  onClose: () => void;
  monthLabel: string;
  currency: Currency;
  isGenerating: boolean;
  onGenerate: (options: BudgetGeneratorOptions) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const profileGroupName = useId();
  const includeFixedId = useId();

  const [profile, setProfile] = useState<BudgetProfile>(
    currency === "KES" ? "COMMUTER_BASELINE" : "CURRENCY_GLOBAL"
  );
  const [includeFixedCategories, setIncludeFixedCategories] = useState(false);
  const [fixedObligations, setFixedObligations] = useState<Record<string, string>>({
    rent: "",
    food: "",
    education: "",
    family: "",
  });

  useNativeDialog(dialogRef, isOpen);

  useEffect(() => {
    if (isOpen) {
      setProfile(currency === "KES" ? "COMMUTER_BASELINE" : "CURRENCY_GLOBAL");
    }
  }, [isOpen, currency]);

  function handleClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanedFixed: Record<string, string> = {};
    if (includeFixedCategories) {
      for (const [k, v] of Object.entries(fixedObligations)) {
        const trimmed = v.trim();
        if (trimmed && /^\d+(\.\d{1,2})?$/.test(trimmed) && Number(trimmed) > 0) {
          cleanedFixed[k] = trimmed;
        }
      }
    }
    onGenerate({
      profile,
      includeFixedCategories,
      fixedObligations: cleanedFixed,
    });
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={handleClose}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-[#E5EBE8] bg-white p-0 text-slate-800 shadow-2xl"
    >
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
              <LuSettings2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Budget Planner V2</span>
            </div>
            <h1 id={headingId} className="text-xl font-bold text-slate-900 tracking-tight">
              Configure &amp; Generate Plan
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose a lifestyle profile for {monthLabel} ({currency}) and optionally include fixed
              contract obligations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close budget generator settings"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <LuX className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Lifestyle Profile Radio Group */}
          <fieldset>
            <legend className="text-xs font-semibold text-slate-700 mb-2">
              Lifestyle Profile
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PROFILE_LIST.map((profileId) => {
                const cfg = BUDGET_PROFILE_CONFIGS[profileId];
                const radioId = `${profileGroupName}-${profileId}`;
                const checked = profile === profileId;
                return (
                  <div key={profileId} className="relative">
                    <input
                      id={radioId}
                      type="radio"
                      name={profileGroupName}
                      value={profileId}
                      checked={checked}
                      onChange={() => setProfile(profileId)}
                      className="visually-hidden peer"
                    />
                    <label
                      htmlFor={radioId}
                      className={`block rounded-xl border p-3 cursor-pointer transition-all peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0F5147] ${
                        checked
                          ? "bg-[#F0F9F6] border-[#0F5147] ring-1 ring-[#0F5147]/20"
                          : "bg-slate-50/70 border-slate-200 hover:bg-slate-100/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{cfg.label}</span>
                        {checked && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-[#0F5147] text-white">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {cfg.description}
                      </p>
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          {/* Controlled Fixed Categories Toggle */}
          <div className="rounded-xl border border-[#E5EBE8] bg-[#F8FAF9] p-4 space-y-3">
            <div className="flex items-start gap-3">
              <input
                id={includeFixedId}
                type="checkbox"
                checked={includeFixedCategories}
                onChange={(e) => setIncludeFixedCategories(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#0F5147] accent-[#0F5147] focus:ring-[#0F5147] cursor-pointer"
              />
              <div>
                <label
                  htmlFor={includeFixedId}
                  className="text-xs font-bold text-slate-900 cursor-pointer"
                >
                  Include fixed living categories (Rent, Food, Education, Family)
                </label>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Leave unchecked to preserve your streamlined baseline. When checked, you can enter
                  exact fixed amounts below or let the profile estimate them.
                </p>
              </div>
            </div>

            {includeFixedCategories && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5EBE8]">
                {FIXED_OBLIGATION_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label
                      htmlFor={`${includeFixedId}-${field.key}`}
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      {field.label} (optional fixed)
                    </label>
                    <div className="relative flex items-center">
                      <span
                        aria-hidden="true"
                        className="absolute left-3 text-xs font-semibold text-slate-400"
                      >
                        {getCurrencySymbol(currency).trim()}
                      </span>
                      <input
                        id={`${includeFixedId}-${field.key}`}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={fixedObligations[field.key] ?? ""}
                        onChange={(e) =>
                          setFixedObligations((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder="Auto"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-11 pr-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isGenerating}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F5147] hover:bg-[#0C433A] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-60"
            >
              {isGenerating ? "Generating Plan..." : "Generate Budget Plan"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Interactive Visual Allocator Dialog (Sliders + Category Locking)           */
/* -------------------------------------------------------------------------- */

export function BudgetAllocatorDialog({
  isOpen,
  onClose,
  budget,
  categories,
  monthLabel,
  currency,
  isSaving,
  onSave,
}: {
  isOpen: boolean;
  onClose: () => void;
  budget: BudgetVsActualSummary | null;
  categories: Category[];
  monthLabel: string;
  currency: Currency;
  isSaving: boolean;
  onSave: (allocations: Record<string, string>) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [lockedIds, setLockedIds] = useState<Set<string>>(new Set());

  useNativeDialog(dialogRef, isOpen && Boolean(budget));

  useEffect(() => {
    if (isOpen && budget) {
      const next: Record<string, string> = {};
      for (const cat of categories) {
        const existing = budget.categories.find((c) => c.categoryId === cat.id);
        next[cat.id] = existing ? existing.allocated : "0.00";
      }
      setAllocations(next);
      setLockedIds(new Set());
    }
  }, [isOpen, budget, categories]);

  function handleClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose();
  }

  const expectedIncomeDec = useMemo(
    () => (budget ? toDecimal(budget.expectedIncome) : new Decimal(0)),
    [budget]
  );

  // Slider step adapts sensibly by currency
  const sliderStep = currency === "KES" ? 100 : 5;
  const sliderMax = useMemo(() => {
    const base = expectedIncomeDec.gt(0) ? expectedIncomeDec.toNumber() : currency === "KES" ? 50000 : 2000;
    return Math.max(sliderStep * 10, Math.ceil(base / sliderStep) * sliderStep);
  }, [expectedIncomeDec, currency, sliderStep]);

  // Live deterministic summary calculations
  const liveTotals = useMemo(() => {
    let totalAlloc = new Decimal(0);
    let savingsAlloc = new Decimal(0);

    for (const cat of categories) {
      const raw = (allocations[cat.id] ?? "").trim();
      if (!raw) continue;
      let val: Decimal;
      try {
        val = Decimal.max(new Decimal(0), toDecimal(raw));
      } catch {
        val = new Decimal(0);
      }
      totalAlloc = totalAlloc.plus(val);
      const lower = cat.name.trim().toLowerCase();
      if (lower === "savings" || lower === "investment") {
        savingsAlloc = savingsAlloc.plus(val);
      }
    }

    const surplus = expectedIncomeDec.minus(totalAlloc);
    const savingsRate = expectedIncomeDec.gt(0)
      ? savingsAlloc.div(expectedIncomeDec).mul(100).toFixed(1)
      : "0.0";

    return {
      totalAlloc: formatAmount(totalAlloc),
      surplus: formatAmount(surplus),
      isOverIncome: expectedIncomeDec.gt(0) && surplus.isNegative(),
      savingsRate,
    };
  }, [allocations, categories, expectedIncomeDec]);

  function toggleLock(catId: string) {
    setLockedIds((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) {
        next.delete(catId);
      } else {
        next.add(catId);
      }
      return next;
    });
  }

  function handleAutoBalance() {
    if (!budget || expectedIncomeDec.lte(0)) return;
    const rebalanced = rebalanceBudgetAllocations({
      allocations,
      lockedIds,
      targetTotal: expectedIncomeDec,
      currency,
    });
    setAllocations(rebalanced.allocations);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSave(allocations);
  }

  const currencySymbol = getCurrencySymbol(currency);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={handleClose}
      className="m-auto w-[min(42rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-hidden rounded-3xl border border-[#E5EBE8] bg-white p-0 text-slate-800 shadow-2xl"
    >
      {budget && (
        <div className="flex flex-col max-h-[calc(100dvh-2rem)]">
          {/* Header */}
          <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
                <LuSlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Interactive Visual Allocator</span>
              </div>
              <h1 id={headingId} className="text-xl font-bold text-slate-900 tracking-tight">
                Customize {monthLabel} Envelopes
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Drag sliders or type exact amounts. Lock priority categories and auto-balance the rest.
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close visual allocator"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <LuX className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Live Summary Bar */}
          <div
            role="status"
            aria-live="polite"
            className="px-6 py-3.5 bg-[#F8FAF9] border-b border-[#E5EBE8] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-semibold">
                  Allocated / Income
                </span>
                <span className="font-bold text-slate-900">
                  {formatMoneyWithCurrency(liveTotals.totalAlloc, currency)}
                </span>
                <span className="text-slate-400">
                  {" "}
                  / {formatMoneyWithCurrency(budget.expectedIncome, currency)}
                </span>
              </div>

              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-semibold">
                  Unallocated Surplus
                </span>
                <span
                  className={`font-bold ${
                    liveTotals.isOverIncome ? "text-rose-600" : "text-emerald-700"
                  }`}
                >
                  {liveTotals.isOverIncome ? "" : "+"}
                  {formatMoneyWithCurrency(liveTotals.surplus, currency)}
                </span>
              </div>

              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-semibold">
                  Savings Rate
                </span>
                <span className="font-bold text-[#0F5147]">{liveTotals.savingsRate}%</span>
              </div>
            </div>

            {expectedIncomeDec.gt(0) && (
              <button
                type="button"
                onClick={handleAutoBalance}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#E8F5F1] hover:bg-[#D5EFE7] text-[#0F5147] border border-[#D1EFE6] transition-colors cursor-pointer"
              >
                <LuScale className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Auto-Balance Unlocked</span>
              </button>
            )}
          </div>

          {liveTotals.isOverIncome && (
            <div
              role="alert"
              className="mx-6 mt-3 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs text-rose-700 flex items-center gap-2"
            >
              <LuCircleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Total allocations exceed expected monthly income. Click{" "}
                <strong>Auto-Balance Unlocked</strong> to fit within your income.
              </span>
            </div>
          )}

          {/* Scrollable Category Sliders */}
          <form
            onSubmit={handleSubmit}
            className="flex-1 flex flex-col min-h-0 overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3.5">
              {categories.map((cat) => {
                const existingRow = budget.categories.find((c) => c.categoryId === cat.id);
                const isEssential = existingRow ? existingRow.isEssential : false;
                const spentDec = existingRow ? toDecimal(existingRow.actual) : new Decimal(0);
                const rawAlloc = allocations[cat.id] ?? "0.00";
                let allocDec = new Decimal(0);
                try {
                  allocDec = rawAlloc.trim() ? Decimal.max(new Decimal(0), toDecimal(rawAlloc)) : new Decimal(0);
                } catch {
                  allocDec = new Decimal(0);
                }
                const diffDec = allocDec.minus(spentDec);
                const coincides = diffDec.abs().lt("0.005") && allocDec.gt(0);
                const isLocked = lockedIds.has(cat.id);
                const numericVal = Math.min(sliderMax, allocDec.toNumber());
                const sliderId = `slider-${cat.id}`;
                const inputId = `input-${cat.id}`;

                return (
                  <div
                    key={cat.id}
                    className={`p-4 rounded-2xl border transition-colors space-y-2 ${
                      isLocked
                        ? "border-[#0F5147]/30 bg-[#F0F9F6]/60"
                        : "border-slate-200/80 bg-slate-50/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleLock(cat.id)}
                          aria-pressed={isLocked}
                          aria-label={isLocked ? `Unlock ${cat.name}` : `Lock ${cat.name}`}
                          title={isLocked ? "Unlock category" : "Lock category amount"}
                          className={`p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                            isLocked
                              ? "bg-[#0F5147] text-white border-[#0F5147]"
                              : "bg-white text-slate-500 border-slate-200 hover:text-[#0F5147] hover:border-[#0F5147]/40"
                          }`}
                        >
                          {isLocked ? (
                            <LuLock className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <LuLockOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <label
                            htmlFor={sliderId}
                            className="block text-xs font-bold text-slate-900 truncate"
                          >
                            {cat.name}
                          </label>
                          <div className="text-[10px] text-slate-500">
                            {isEssential ? "Essential" : "Flexible"} &bull; Spent:{" "}
                            <strong className="text-slate-700">
                              {formatMoneyWithCurrency(spentDec, currency)}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 w-28 sm:w-36 shrink-0">
                        <label htmlFor={inputId} className="visually-hidden">
                          {cat.name} exact amount
                        </label>
                        <span className="text-xs font-semibold text-slate-500">
                          {currencySymbol.trim()}
                        </span>
                        <input
                          id={inputId}
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          disabled={isLocked}
                          value={rawAlloc}
                          onChange={(e) =>
                            setAllocations((prev) => ({
                              ...prev,
                              [cat.id]: e.target.value,
                            }))
                          }
                          placeholder="0.00"
                          className="w-full min-h-[40px] text-right text-sm font-bold rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147] disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>
                    </div>

                    {/* Brand-consistent native range slider */}
                    <input
                      id={sliderId}
                      type="range"
                      min={0}
                      max={sliderMax}
                      step={sliderStep}
                      disabled={isLocked}
                      value={numericVal}
                      aria-valuetext={formatMoneyWithCurrency(allocDec, currency)}
                      onChange={(e) =>
                        setAllocations((prev) => ({
                          ...prev,
                          [cat.id]: Number(e.target.value).toFixed(2),
                        }))
                      }
                      style={
                        {
                          "--attr-min": 0,
                          "--attr-max": sliderMax,
                          "--control-value": numericVal,
                        } as React.CSSProperties
                      }
                      className="budget-slider"
                    />

                    {/* Remainder vs Spent Line */}
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/50">
                      <span className="text-slate-500">Remainder vs Spent:</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          coincides
                            ? "text-blue-700 font-bold"
                            : diffDec.gt(0)
                            ? "text-emerald-700 font-bold"
                            : "text-rose-600 font-bold"
                        }`}
                      >
                        {coincides ? (
                          <>
                            <LuSparkles className="w-3 h-3" aria-hidden="true" />
                            <span>Matches Spent Exactly ({currencySymbol}0.00 left)</span>
                          </>
                        ) : diffDec.gt(0) ? (
                          `+${formatMoneyWithCurrency(diffDec, currency)} remaining cushion`
                        ) : (
                          `-${formatMoneyWithCurrency(diffDec.abs(), currency)} over allocated budget`
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="min-h-[44px] inline-flex items-center gap-1.5 bg-[#0F5147] hover:bg-[#0C433A] text-white px-5 py-2 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow-md disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? "Saving..." : "Save Allocations"}
              </button>
            </div>
          </form>
        </div>
      )}
    </dialog>
  );
}
