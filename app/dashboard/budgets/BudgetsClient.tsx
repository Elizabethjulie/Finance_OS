"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import {
  TargetIcon,
  FlowIcon,
  PiggyBankIcon,
  TrendUpIcon,
  CalendarIcon,
  PlusIcon,
  RefreshIcon,
  CheckIcon,
  LightbulbIcon,
} from "@/components/ui/icons";
import {
  LuChevronLeft,
  LuChevronRight,
  LuX,
  LuChevronDown,
  LuChevronUp,
  LuPencil,
  LuSparkles,
  LuSlidersHorizontal,
  LuSettings2,
  LuShieldCheck,
  LuTriangleAlert,
  LuCircleCheck,
  LuTarget,
} from "react-icons/lu";
import type { Account, Category, Currency, Transaction } from "@/lib/generated/prisma/client";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import {
  summarizeBudgetHealth,
  type BudgetVsActualSummary,
} from "@/lib/finance/budget";
import { getCurrencySymbol } from "@/lib/finance/money";
import { generateBudgetAction, updateBudgetAllocationsAction } from "@/app/budgets/actions";
import { updateTransactionAction } from "@/app/transactions/actions";
import {
  BudgetAllocatorDialog,
  BudgetGeneratorDialog,
  type BudgetGeneratorOptions,
} from "./BudgetAllocatorDialog";

interface BudgetsClientProps {
  user: {
    name: string;
    baseCurrency: string;
  };
  accounts: Account[];
  categories: Category[];
  initialBudget: BudgetVsActualSummary | null;
  selectedYear: number;
  selectedMonth: number;
  selectedCurrency?: Currency;
  monthTransactions?: (Transaction & { account?: Account | null; category?: Category | null })[];
}

const CURRENCIES: Currency[] = ["KES", "EUR", "USD", "GBP"];

function formatWithCommas(amountStr: string): string {
  const parts = (amountStr || "0.00").split(".");
  const intPart = parts[0] || "0";
  const decPart = (parts[1] || "00").slice(0, 2).padEnd(2, "0");
  const sign = intPart.startsWith("-") ? "-" : "";
  const digits = sign ? intPart.slice(1) : intPart;
  const withCommas = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${withCommas}.${decPart}`;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function BudgetsClient({
  user,
  accounts,
  categories,
  initialBudget,
  selectedYear,
  selectedMonth,
  selectedCurrency,
  monthTransactions = [],
}: BudgetsClientProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [isGenerating, startGenerating] = useTransition();
  const [isUpdating, startUpdating] = useTransition();
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [envelopeFilter, setEnvelopeFilter] = useState<"ALL" | "ON_TRACK" | "ATTENTION">("ALL");
  const [bufferReservedIntent, setBufferReservedIntent] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Spend editing states
  const [expandedEnvelopeId, setExpandedEnvelopeId] = useState<string | null>(null);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [editingAmount, setEditingAmount] = useState<string>("");
  const [isSavingTx, setIsSavingTx] = useState(false);

  const activeCurrency = selectedCurrency || (initialBudget?.currency as Currency) || (user.baseCurrency as Currency);
  const currencySymbol = getCurrencySymbol(activeCurrency);

  function handleSaveTxAmount(txId: string) {
    if (!editingAmount || Number(editingAmount) <= 0) return;
    setIsSavingTx(true);
    startUpdating(async () => {
      const res = await updateTransactionAction(txId, {
        amount: Number(editingAmount).toFixed(2),
      });
      setIsSavingTx(false);
      if (res.error) {
        setFeedbackNotice({ type: "error", message: res.error });
      } else {
        setFeedbackNotice({
          type: "success",
          message: "Transaction amount updated. Envelope recalculated.",
        });
        setEditingTxId(null);
        router.refresh();
      }
      setTimeout(() => setFeedbackNotice(null), 3500);
    });
  }

  function handleMonthChange(newYear: number, newMonth: number) {
    router.push(`/dashboard/budgets?year=${newYear}&month=${newMonth}&currency=${activeCurrency}`);
  }

  function handleSelectCurrency(curr: Currency) {
    router.push(`/dashboard/budgets?year=${selectedYear}&month=${selectedMonth}&currency=${curr}`);
  }

  function handlePrevMonth() {
    if (selectedMonth === 1) {
      handleMonthChange(selectedYear - 1, 12);
    } else {
      handleMonthChange(selectedYear, selectedMonth - 1);
    }
  }

  function handleNextMonth() {
    if (selectedMonth === 12) {
      handleMonthChange(selectedYear + 1, 1);
    } else {
      handleMonthChange(selectedYear, selectedMonth + 1);
    }
  }

  function handleGenerateBudget(options?: BudgetGeneratorOptions) {
    startGenerating(async () => {
      const formData = new FormData();
      formData.set("year", String(selectedYear));
      formData.set("month", String(selectedMonth));
      formData.set("currency", activeCurrency);
      if (options) {
        formData.set("profile", options.profile);
        formData.set("includeFixedCategories", String(options.includeFixedCategories));
        if (Object.keys(options.fixedObligations).length > 0) {
          formData.set("fixedObligations", JSON.stringify(options.fixedObligations));
        }
      }

      const res = await generateBudgetAction({}, formData);
      if (res.error) {
        setFeedbackNotice({ type: "error", message: res.error });
      } else {
        setIsGeneratorOpen(false);
        setFeedbackNotice({
          type: "success",
          message: `Goal-based budget generated for ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear} (${activeCurrency}).`,
        });
        router.refresh();
      }
      setTimeout(() => setFeedbackNotice(null), 4000);
    });
  }

  function handleSaveAllocations(nextAllocations: Record<string, string>) {
    if (!initialBudget) return;

    startUpdating(async () => {
      const categoryInputs = Object.entries(nextAllocations).map(([categoryId, allocated]) => {
        const catRow = initialBudget.categories.find((c) => c.categoryId === categoryId);
        return {
          categoryId,
          allocated: allocated.trim() === "" ? "0.00" : allocated.trim(),
          isEssential: catRow?.isEssential ?? false,
        };
      });

      const res = await updateBudgetAllocationsAction(initialBudget.budgetId, {
        categories: categoryInputs,
      });

      if (res.error) {
        setFeedbackNotice({ type: "error", message: res.error });
      } else {
        setFeedbackNotice({
          type: "success",
          message: "Budget allocations updated successfully.",
        });
        setIsEditModalOpen(false);
        router.refresh();
      }
      setTimeout(() => setFeedbackNotice(null), 4000);
    });
  }

  // Deterministic pre-spend buffer and spending health summary
  const health = initialBudget ? summarizeBudgetHealth(initialBudget) : null;
  const unallocatedNumber = health ? Number(health.unallocatedBuffer) : 0;
  const onTrackTotalCount = health ? health.onTrackCount + health.exactMatchCount : 0;
  const attentionTotalCount = health ? health.overBudgetCount + health.nearingLimitCount : 0;

  const visibleCategories = initialBudget
    ? initialBudget.categories.filter((cat) => {
        if (envelopeFilter === "ON_TRACK") {
          return health?.onTrackCategoryIds.includes(cat.categoryId) ?? true;
        }
        if (envelopeFilter === "ATTENTION") {
          return health?.attentionCategoryIds.includes(cat.categoryId) ?? false;
        }
        return true;
      })
    : [];

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-800 flex flex-col">
      <Header
        userName={user.name || "User"}
        accounts={accounts}
        defaultCurrency={user.baseCurrency}
      />

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-8 py-8 flex-1 flex flex-col gap-8">
        {/* Top Header & Period Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#E8F5F1] text-[#0F5147] mb-2">
              <TargetIcon className="w-3.5 h-3.5" />
              <span>{t.budgets.eyebrow}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {t.budgets.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {t.budgets.subtitle}
            </p>
          </div>

          {/* Actions & Switchers */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Currency Selector Pill */}
            <div className="inline-flex items-center bg-white border border-[#E5EBE8] rounded-full p-0.5 shadow-2xs">
              {CURRENCIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleSelectCurrency(c)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    activeCurrency === c
                      ? "bg-[#0F5147] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Month / Year Switcher */}
            <div className="inline-flex items-center bg-white border border-[#E5EBE8] rounded-full p-1 shadow-2xs">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                aria-label={t.budgets.previousMonth}
              >
                <LuChevronLeft className="w-3.5 h-3.5" />
              </button>
              <div className="px-3 py-1 text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {t.months[selectedMonth - 1]} {selectedYear}
                </span>
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                aria-label={t.budgets.nextMonth}
              >
                <LuChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {initialBudget && (
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="inline-flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 px-4 py-2 rounded-full text-xs font-semibold transition-all shadow-2xs cursor-pointer"
              >
                <LuSlidersHorizontal className="w-3.5 h-3.5 text-[#0F5147]" aria-hidden="true" />
                <span>{t.budgets.visualAllocator}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => setIsGeneratorOpen(true)}
              className="inline-flex items-center gap-1.5 bg-[#0F5147] hover:bg-[#0C433A] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow-md disabled:opacity-50 cursor-pointer"
            >
              {initialBudget ? (
                <LuSettings2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <RefreshIcon className={`w-3.5 h-3.5 ${isGenerating ? "animate-spin" : ""}`} />
              )}
              <span>
                {isGenerating
                  ? t.insights.generating
                  : initialBudget
                  ? t.budgets.regenerate
                  : t.budgets.generateBudget}
              </span>
            </button>
          </div>
        </div>

        {/* Feedback Alert Toast */}
        {feedbackNotice && (
          <div
            className={`rounded-2xl border p-4 text-xs font-medium flex items-center justify-between ${
              feedbackNotice.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-800"
            }`}
          >
            <span>{feedbackNotice.message}</span>
            <button
              type="button"
              onClick={() => setFeedbackNotice(null)}
              className="text-slate-400 hover:text-slate-700 p-0.5 rounded ml-4 transition-colors"
              aria-label="Dismiss notice"
            >
              <LuX className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!initialBudget ? (
          /* Empty State: No budget generated yet */
          <div className="bg-white rounded-3xl border border-[#E5EBE8] p-10 sm:p-16 text-center shadow-xs flex flex-col items-center justify-center my-6">
            <div className="w-14 h-14 rounded-2xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center mb-5">
              <TargetIcon className="w-7 h-7" />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight max-w-md">
              No budget set for {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-2.5 max-w-lg leading-relaxed">
              Finance OS calculates your exact monthly baseline by looking at verified income sources,
              allocating essentials first, meeting active savings/investment goal deadlines, and buffering flexible expenses.
            </p>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => setIsGeneratorOpen(true)}
              className="mt-7 inline-flex items-center gap-2 bg-[#0F5147] hover:bg-[#0C433A] text-white px-6 py-3 rounded-full text-xs sm:text-sm font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer disabled:opacity-50"
            >
              <PlusIcon className="w-4 h-4" />
              <span>{isGenerating ? "Calculating allocations..." : `Generate ${MONTH_NAMES[selectedMonth - 1]} Budget`}</span>
            </button>
          </div>
        ) : (
          /* Budget Content */
          <>
            {/* 4 Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Expected Income */}
              <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
                  <span>{t.budgets.expectedIncome}</span>
                  <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
                    <TrendUpIcon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {currencySymbol}
                  {formatWithCommas(initialBudget.expectedIncome)}
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  Normalized monthly baseline
                </p>
              </div>

              {/* Card 2: Total Allocated */}
              <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
                  <span>{t.budgets.totalAllocated}</span>
                  <div className="w-7 h-7 rounded-lg bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center">
                    <FlowIcon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {currencySymbol}
                  {formatWithCommas(initialBudget.totalAllocated)}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-2">
                  <span>Spent:</span>
                  <span className="font-semibold text-slate-800">
                    {currencySymbol}
                    {formatWithCommas(initialBudget.totalActualSpending)}
                  </span>
                </div>
              </div>

              {/* Card 3: Goals & Savings Target */}
              <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
                  <span>{t.budgets.savingsTarget}</span>
                  <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                    <PiggyBankIcon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {currencySymbol}
                  {formatWithCommas(initialBudget.savingsTarget)}
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  Dedicated goal &amp; MMF funding
                </p>
              </div>

              {/* Card 4: Remaining Cushion / Unallocated */}
              <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
                  <span>{t.budgets.unallocatedBuffer}</span>
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <CheckIcon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-bold text-emerald-700 tracking-tight">
                  +{currencySymbol}
                  {formatWithCommas(unallocatedNumber.toFixed(2))}
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  Safe uncommitted cash cushion
                </p>
              </div>
            </div>

            {/* Pre-Spend Buffer Actionable Guidance */}
            {health && unallocatedNumber > 0 && (
              <div className="rounded-2xl bg-[#F0F9F6] border border-[#D1EFE6] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#0F5147] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <LuShieldCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900">
                        Put Your {currencySymbol}
                        {formatWithCommas(health.unallocatedBuffer)} Buffer to Work
                      </h3>
                      {bufferReservedIntent && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          <LuCircleCheck className="w-3 h-3" aria-hidden="true" />
                          Held as safe cash reserve
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Plan where this uncommitted cash goes <strong>before spending</strong> — direct
                      it toward a savings goal/MMF, boost an envelope, or hold it as an emergency cushion.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    href={`/dashboard/goals?currency=${activeCurrency}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#0F5147] hover:bg-[#0C433A] text-white shadow-xs transition-colors whitespace-nowrap"
                  >
                    <LuTarget className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.budgets.moveToGoalMmf}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-[#D1EFE6] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LuSlidersHorizontal className="w-3.5 h-3.5 text-[#0F5147]" aria-hidden="true" />
                    <span>{t.budgets.adjustEnvelopes}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBufferReservedIntent((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      bufferReservedIntent
                        ? "bg-emerald-100 border-emerald-300 text-emerald-900"
                        : "bg-white/70 hover:bg-white border-[#D1EFE6] text-[#0F5147]"
                    }`}
                  >
                    <span>{bufferReservedIntent ? "Reserved ✓" : "Keep as Cash Reserve"}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Over-Income Warning Banner */}
            {health && health.isOverIncomeAllocated && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-50 border border-rose-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-900"
              >
                <div className="flex items-start gap-2.5">
                  <LuTriangleAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Over-allocated by {currencySymbol}{formatWithCommas(health.overIncomeAmount)}:</strong>{" "}
                    Your planned envelopes exceed your expected monthly income. Open the Visual Allocator
                    and click <strong>Auto-Balance Unlocked</strong> to fit within your income.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(true)}
                  className="self-end sm:self-auto px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold whitespace-nowrap cursor-pointer"
                >
                  Rebalance Now
                </button>
              </div>
            )}

            {/* Plain-Language Rationale Card */}
            <div className="rounded-2xl bg-white border border-[#E5EBE8] p-5 sm:p-6 shadow-xs flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center shrink-0 mt-0.5">
                <LightbulbIcon className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Allocation Strategy &amp; Rationale
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {initialBudget.rationale}
                </p>
              </div>
            </div>

            {/* Category Envelopes Table / List */}
            <div className="bg-white rounded-3xl border border-[#E5EBE8] shadow-xs overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Category Spending Envelopes</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    See where money is spent right and where it needs attention in real time.
                  </p>
                </div>

                {/* Spending Health Filter Pills */}
                <div
                  role="group"
                  aria-label="Filter envelopes by spending health"
                  className="flex flex-wrap items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={() => setEnvelopeFilter("ALL")}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      envelopeFilter === "ALL"
                        ? "bg-[#0F5147] text-white border-[#0F5147]"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {t.budgets.filterAll} ({initialBudget.categories.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setEnvelopeFilter("ON_TRACK")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      envelopeFilter === "ON_TRACK"
                        ? "bg-emerald-700 text-white border-emerald-700"
                        : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                    }`}
                  >
                    <LuCircleCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {t.budgets.filterOnTrack} ({onTrackTotalCount})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEnvelopeFilter("ATTENTION")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      envelopeFilter === "ATTENTION"
                        ? "bg-rose-600 text-white border-rose-600"
                        : attentionTotalCount > 0
                        ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                        : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <LuTriangleAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {t.budgets.filterNeedsAttention} ({attentionTotalCount})
                      {health && Number(health.overBudgetTotal) > 0
                        ? ` • ${currencySymbol}${formatWithCommas(health.overBudgetTotal)}`
                        : ""}
                    </span>
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {visibleCategories.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                      <LuCircleCheck className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-bold text-slate-800">
                      {envelopeFilter === "ATTENTION"
                        ? "All envelopes are healthy!"
                        : "No envelopes match this filter."}
                    </p>
                    <p className="text-xs text-slate-400">
                      {envelopeFilter === "ATTENTION"
                        ? "Zero categories are over budget or nearing their limit right now."
                        : "Switch back to All to inspect every spending envelope."}
                    </p>
                    <button
                      type="button"
                      onClick={() => setEnvelopeFilter("ALL")}
                      className="mt-2 inline-flex px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#E8F5F1] text-[#0F5147] hover:bg-[#D5EFE7] cursor-pointer"
                    >
                      Show all envelopes
                    </button>
                  </div>
                ) : visibleCategories.map((cat) => {
                  const percentNum = Number(cat.percentUsed) || 0;
                  const isOver = cat.isOverBudget;
                  const remainingNum = Number(cat.remaining) || 0;
                  const isCoinciding = Math.abs(remainingNum) < 0.005 && Number(cat.allocated) > 0;
                  const envelopeTxs = (monthTransactions || []).filter(
                    (t) => t.categoryId === cat.categoryId && t.type === "EXPENSE"
                  );

                  return (
                    <div key={cat.categoryId} className="p-4 sm:p-6 hover:bg-slate-50/50 transition-colors">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {cat.categoryName}
                          </span>
                          {cat.isEssential ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-100">
                              Essential
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                              Discretionary
                            </span>
                          )}
                          {isCoinciding ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              <LuSparkles className="w-3 h-3" aria-hidden="true" />
                              <span>Coincides with allocation</span>
                            </span>
                          ) : isOver ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                              Over budget by {currencySymbol}
                              {formatWithCommas(Math.abs(remainingNum).toFixed(2))}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-xs">
                          <div>
                            <span className="text-slate-400">Spent: </span>
                            <span className={`font-bold ${isOver ? "text-rose-600" : isCoinciding ? "text-blue-700" : "text-slate-900"}`}>
                              {currencySymbol}
                              {formatWithCommas(cat.actual)}
                            </span>
                          </div>
                          <span aria-hidden="true" className="hidden sm:inline text-slate-300">/</span>
                          <div>
                            <span className="text-slate-400">Allocated: </span>
                            <span className="font-bold text-slate-900">
                              {currencySymbol}
                              {formatWithCommas(cat.allocated)}
                            </span>
                          </div>
                          <span aria-hidden="true" className="hidden sm:inline text-slate-300">/</span>
                          <div>
                            <span className="text-slate-400">Remainder: </span>
                            <span
                              className={`font-bold ${
                                isCoinciding
                                  ? "text-blue-700"
                                  : remainingNum < 0
                                  ? "text-rose-600"
                                  : "text-emerald-700"
                              }`}
                            >
                              {isCoinciding
                                ? `${currencySymbol}0.00 (Exact)`
                                : `${remainingNum < 0 ? "-" : "+"}${currencySymbol}${formatWithCommas(Math.abs(remainingNum).toFixed(2))}`}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Visual Progress Bar */}
                      <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isOver
                              ? "bg-rose-500"
                              : isCoinciding
                              ? "bg-blue-600"
                              : percentNum >= 80
                              ? "bg-amber-400"
                              : "bg-[#0F5147]"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, percentNum))}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
                        <span>{percentNum.toFixed(1)}% of envelope utilized</span>
                        <span>
                          {isCoinciding
                            ? "Exact match to allocation"
                            : isOver
                            ? "Alert: Exceeded allocation"
                            : `${currencySymbol}${formatWithCommas(Math.abs(remainingNum).toFixed(2))} remaining cushion`}
                        </span>
                      </div>

                      {/* Quick Spend View & Edit toggle */}
                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setExpandedEnvelopeId(expandedEnvelopeId === cat.categoryId ? null : cat.categoryId)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5147] hover:underline cursor-pointer"
                        >
                          <LuPencil className="w-3.5 h-3.5" />
                          <span>
                            {expandedEnvelopeId === cat.categoryId
                              ? "Hide Spend Breakdown"
                              : `View & Edit Spend (${envelopeTxs.length} transaction${envelopeTxs.length === 1 ? "" : "s"})`}
                          </span>
                          {expandedEnvelopeId === cat.categoryId ? (
                            <LuChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <LuChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <span className="text-[11px] text-slate-500">
                          Envelope Status:{" "}
                          <strong
                            className={
                              isCoinciding
                                ? "text-blue-700"
                                : isOver
                                ? "text-rose-600"
                                : "text-emerald-700"
                            }
                          >
                            {isCoinciding
                              ? "Coincides 100% with budget"
                              : isOver
                              ? `Over by ${currencySymbol}${formatWithCommas(Math.abs(remainingNum).toFixed(2))}`
                              : `${currencySymbol}${formatWithCommas(remainingNum.toFixed(2))} remainder`}
                          </strong>
                        </span>
                      </div>

                      {/* Collapsible Spend Details & Inline Editor */}
                      {expandedEnvelopeId === cat.categoryId && (
                        <div className="mt-3 p-4 bg-slate-50/80 rounded-2xl border border-slate-200/60 space-y-3 animate-in fade-in duration-150">
                          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                            <span>Expenses in {cat.categoryName} ({activeCurrency})</span>
                            <span className="text-[11px] font-normal text-slate-500">
                              Total Spent: {currencySymbol}{formatWithCommas(cat.actual)}
                            </span>
                          </div>

                          {envelopeTxs.length === 0 ? (
                            <p className="text-xs text-slate-400 py-1">
                              No expenses logged for {cat.categoryName} this month.
                            </p>
                          ) : (
                            <div className="divide-y divide-slate-200/60">
                              {envelopeTxs.map((tx) => (
                                <div key={tx.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                  <div>
                                    <p className="font-semibold text-slate-900">{tx.description}</p>
                                    <p className="text-[10px] text-slate-400">
                                      {new Date(tx.date).toLocaleDateString()} • {tx.account?.name || "Account"}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-2 self-end sm:self-auto">
                                    {editingTxId === tx.id ? (
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-semibold text-slate-600">{currencySymbol}</span>
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          aria-label={`Edit amount for ${tx.description}`}
                                          value={editingAmount}
                                          onChange={(e) => setEditingAmount(e.target.value)}
                                          className="w-24 px-2 py-1 text-base sm:text-xs font-bold bg-white border border-slate-300 rounded-lg text-right focus:outline-none focus:border-[#0F5147]"
                                          placeholder="0.00"
                                        />
                                        <button
                                          type="button"
                                          disabled={isSavingTx}
                                          onClick={() => handleSaveTxAmount(tx.id)}
                                          className="px-2.5 py-1 text-xs font-semibold bg-[#0F5147] text-white rounded-lg hover:bg-[#0C433A] cursor-pointer disabled:opacity-50"
                                        >
                                          {isSavingTx ? "Saving..." : "Save"}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingTxId(null)}
                                          className="px-2 py-1 text-xs text-slate-500 hover:text-slate-800 rounded-lg"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-2.5">
                                        <span className="font-bold text-slate-900">
                                          {currencySymbol}{formatWithCommas(String(tx.amount))}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingTxId(tx.id);
                                            setEditingAmount(String(tx.amount));
                                          }}
                                          className="px-2.5 py-1 text-[11px] font-semibold text-[#0F5147] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                                        >
                                          Edit Amount
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </main>

      {/* Budget Generator V2 Dialog (Profiles + Fixed Living Categories) */}
      <BudgetGeneratorDialog
        isOpen={isGeneratorOpen}
        onClose={() => setIsGeneratorOpen(false)}
        monthLabel={`${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`}
        currency={activeCurrency}
        isGenerating={isGenerating}
        onGenerate={(opts) => handleGenerateBudget(opts)}
      />

      {/* Interactive Visual Allocator Dialog (Sliders + Category Locking) */}
      <BudgetAllocatorDialog
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        budget={initialBudget}
        categories={categories}
        monthLabel={`${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`}
        currency={activeCurrency}
        isSaving={isUpdating}
        onSave={handleSaveAllocations}
      />
    </div>
  );
}

