"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { AddTransactionModal } from "@/components/AddTransactionModal";
import { CurrencyConverterModal } from "@/components/CurrencyConverterModal";
import { LiveFxOverviewCard } from "@/components/LiveFxOverviewCard";
import {
  IncomeSourceModal,
  type EditableIncomeSource,
} from "@/components/IncomeSourceModal";
import { LogPaydayModal } from "@/components/LogPaydayModal";
import {
  BankIcon,
  FlowIcon,
  TargetIcon,
  BriefcaseIcon,
  LaptopIcon,
  TrendUpIcon,
  CalendarIcon,
  EmptyIllustration,
  PlusIcon,
} from "@/components/ui/icons";
import { LuSparkles, LuLightbulb, LuWallet, LuPencil, LuX, LuBanknote } from "react-icons/lu";
import Decimal from "decimal.js";
import type { Currency, IncomeSource, Account, Transaction, Category } from "@/lib/generated/prisma/client";
import { formatAmount, toDecimal, formatMoneyWithCurrency, getCurrencySymbol } from "@/lib/finance/money";
import { normalizeMonthlyIncome } from "@/lib/finance/budget";
import { computeMonthlyCashFlowView } from "@/lib/finance/cashflow";
import { computeTotalSavingsAndInvestments } from "@/lib/finance/savings";
import type { ComputedGoalProgress } from "@/lib/finance/goals";
import type { SerializedGoalContribution } from "@/services/goal/goal";
import type { AccountWithBalance } from "@/services/account/balances";
import type { DashboardSummaryResult } from "@/services/dashboard/summary";
import { useLanguage } from "@/lib/i18n/LanguageContext";

function formatWithCommas(amountStr: string): string {
  const [intPart, decPart = "00"] = formatAmount(toDecimal(amountStr)).split(".");
  const sign = intPart.startsWith("-") ? "-" : "";
  const digits = sign ? intPart.slice(1) : intPart;
  const withCommas = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${withCommas}.${decPart}`;
}

interface DashboardClientProps {
  user: {
    name: string;
    baseCurrency: string;
  };
  incomeSources: IncomeSource[];
  accounts: Account[];
  accountBalances?: AccountWithBalance[];
  dashboardSummary?: DashboardSummaryResult;
  transactions: (Transaction & {
    account?: Account | null;
    transferAccount?: Account | null;
    category?: Category | null;
  })[];
  goals?: ComputedGoalProgress[];
  goalContributions?: SerializedGoalContribution[];
}

export function DashboardClient({
  user,
  incomeSources,
  accounts,
  accountBalances = [],
  dashboardSummary,
  transactions,
  goals = [],
  goalContributions = [],
}: DashboardClientProps) {
  const router = useRouter();
  const { t, formatDate } = useLanguage();
  const [isAddTransactionOpen, setIsAddTransactionOpen] = useState(false);
  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(false);
  const [editingIncomeSource, setEditingIncomeSource] = useState<EditableIncomeSource | null>(null);
  const [isPaydayOpen, setIsPaydayOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [converterState, setConverterState] = useState<{
    isOpen: boolean;
    from: Currency;
    to: Currency;
    amount: string;
  }>({
    isOpen: false,
    from: (user.baseCurrency === "KES" ? "USD" : "KES") as Currency,
    to: user.baseCurrency as Currency,
    amount: "100",
  });

  function openConverter(from: Currency, to: Currency, amount = "100") {
    setConverterState({ isOpen: true, from, to, amount });
  }

  function showNotice(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  }

  const baseCurr = user.baseCurrency as Currency;
  const currencySymbol = getCurrencySymbol(baseCurr);

  // Strictly isolated monthly recurring income baseline for baseCurr via Decimal.js
  const { monthlyIncome: monthlyTotalDecimal, hasIrregularIncome } = normalizeMonthlyIncome(
    incomeSources.map((src) => ({
      amount: String(src.amount ?? "0"),
      currency: src.currency,
      frequency: src.frequency,
      isActive: src.isActive,
    })),
    baseCurr
  );

  const formattedMonthlyTotal = `${currencySymbol}${formatWithCommas(formatAmount(monthlyTotalDecimal))}`;
  const foreignIncomeCount = incomeSources.filter(
    (s) => s.isActive && s.currency !== baseCurr
  ).length;

  const displaySources = incomeSources;

  const currencySummary = dashboardSummary?.byCurrency?.[baseCurr];

  // Collect isolated per-currency balances for live consolidated portfolio estimation
  const balancesByCurrency: Partial<Record<Currency, string>> = {};
  if (dashboardSummary?.byCurrency) {
    for (const [curr, summary] of Object.entries(dashboardSummary.byCurrency)) {
      balancesByCurrency[curr as Currency] = summary.currentBalance;
    }
  } else if (accountBalances.length > 0) {
    const totals = new Map<Currency, Decimal>();
    for (const acct of accountBalances) {
      const prev = totals.get(acct.currency) ?? new Decimal(0);
      totals.set(acct.currency, prev.plus(toDecimal(acct.balance)));
    }
    totals.forEach((val, curr) => {
      balancesByCurrency[curr] = formatAmount(val);
    });
  }
  const currentBudget = dashboardSummary?.budgetVsActual?.[baseCurr];
  const budgetAllocatedNum = Number(currentBudget?.totalAllocated || "0");
  const budgetActualNum = Number(currentBudget?.totalActualSpending || "0");
  const budgetPercentUsed = budgetAllocatedNum > 0
    ? Math.min(100, (budgetActualNum / budgetAllocatedNum) * 100)
    : 0;

  // Net worth / current balance in baseCurrency from Phase 3 summary or accountBalances
  const totalNetWorthDecimal = currencySummary
    ? toDecimal(currencySummary.currentBalance)
    : accountBalances.length > 0
    ? accountBalances
        .filter((acct) => acct.currency === baseCurr)
        .reduce((acc, acct) => acc.plus(toDecimal(acct.balance)), new Decimal(0))
    : transactions
        .filter((tx) => tx.currency === baseCurr)
        .reduce((acc, tx) => {
          const val = toDecimal(String(tx.amount));
          if (tx.type === "INCOME") return acc.plus(val);
          if (tx.type === "EXPENSE") return acc.minus(val);
          return acc;
        }, new Decimal(0));

  const formattedNetWorth = `${currencySymbol}${formatWithCommas(formatAmount(totalNetWorthDecimal))}`;

  // Transparent Monthly Cash Flow view (uses logged monthly income, or recurring baseline when payday isn't logged yet)
  const cashFlowView = computeMonthlyCashFlowView({
    loggedIncome: currencySummary?.income ?? "0.00",
    loggedSpending: currencySummary?.spending ?? "0.00",
    loggedInvested: currencySummary?.invested ?? "0.00",
    recurringMonthlyBaseline: formatAmount(monthlyTotalDecimal),
  });
  const netRemainingDecimal = toDecimal(cashFlowView.netRemaining);
  const isCashFlowNegative = netRemainingDecimal.lt(0);
  const formattedCashFlow = `${
    netRemainingDecimal.gt(0) ? "+" : netRemainingDecimal.lt(0) ? "-" : ""
  }${currencySymbol}${formatWithCommas(formatAmount(Decimal.abs(netRemainingDecimal)))}`;

  // Unified Savings & Investments: Savings/MMF/Investment accounts & apps + unlinked Goal savings
  const unifiedSavings = computeTotalSavingsAndInvestments({
    currency: baseCurr,
    accounts: accountBalances.map((a) => ({
      id: a.id,
      type: a.type,
      currency: a.currency,
      balance: a.balance,
    })),
    goals: goals.map((g) => ({
      goalId: g.goalId,
      currency: g.currency,
      startingAmount: g.startingAmount,
    })),
    contributions: goalContributions.map((c) => ({
      goalId: c.goalId,
      amount: c.amount,
      currency: c.currency as Currency,
      transactionId: c.transactionId,
    })),
    transactions: transactions.map((tx) => ({
      id: tx.id,
      accountId: tx.accountId,
      transferAccountId: tx.transferAccountId,
    })),
  });
  const formattedSavingsTotal = `${currencySymbol}${formatWithCommas(unifiedSavings.total)}`;

  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 12
      ? t.dashboard.goodMorning
      : hour < 18
      ? t.dashboard.goodAfternoon
      : t.dashboard.goodEvening;

  const todayFormatted = formatDate(now, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-800 flex flex-col">
      {/* Shared Navigation Header */}
      <Header
        userName={user.name || "User"}
        accounts={accounts}
        defaultCurrency={user.baseCurrency}
      />

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-8 py-8 flex-1 flex flex-col gap-8">
        {/* Top Greeting & Date Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              {greeting}, {user.name.split(" ")[0] || t.dashboard.defaultGreetingName}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {t.dashboard.subtitle}
            </p>
          </div>

          <div className="self-start sm:self-auto inline-flex items-center gap-2 bg-white border border-[#E5EBE8] px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-600 shadow-2xs">
            <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {todayFormatted} • {user.baseCurrency} {t.common.baseline}
            </span>
          </div>
        </div>

        {/* Transient Action Feedback Banner */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-[#F0F9F6] border border-[#D1EFE6] px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium text-[#0F5147]"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <LuX className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Total Net Worth */}
          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs hover:shadow-sm transition-shadow">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-3">
              <span>{t.dashboard.totalNetWorth}</span>
              <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <BankIcon className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5 my-1">
              <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                {formattedNetWorth}
              </span>
              <span className="text-xs font-semibold text-slate-400 uppercase">
                {user.baseCurrency}
              </span>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
              <span>
                {accounts.length === 0
                  ? t.dashboard.noAccountsConnected
                  : accounts.length === 1
                  ? t.dashboard.acrossSingleAccount
                  : `${accounts.length} ${t.dashboard.acrossMultipleAccounts}`}
              </span>
            </div>
          </div>

          {/* Card 2: Monthly Cash Flow */}
          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-3">
                <div className="flex items-center gap-1.5">
                  <span>{t.dashboard.monthlyCashFlow}</span>
                  {cashFlowView.usingBaselineIncome && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/80">
                      {t.dashboard.estVsBaseline}
                    </span>
                  )}
                </div>
                <div className="w-8 h-8 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center">
                  <FlowIcon className="w-4 h-4" />
                </div>
              </div>

              <div className="flex items-baseline gap-1.5 my-1">
                <span
                  className={`text-2xl sm:text-3xl font-bold tracking-tight ${
                    isCashFlowNegative ? "text-rose-600" : "text-[#0F5147]"
                  }`}
                >
                  {formattedCashFlow}
                </span>
                <span className="text-xs font-semibold text-slate-400">{t.dashboard.left}</span>
              </div>

              {/* Transparent In vs Out Breakdown */}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                <span>
                  {t.dashboard.inLabel}{" "}
                  <strong className="text-[#0F5147]">
                    +{formatMoneyWithCurrency(cashFlowView.effectiveIncome, baseCurr)}
                  </strong>
                </span>
                <span className="text-slate-300">&bull;</span>
                <span>
                  {t.dashboard.outLabel}{" "}
                  <strong className="text-slate-800">
                    -{formatMoneyWithCurrency(cashFlowView.totalOutflows, baseCurr)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="mt-3.5 pt-2.5 border-t border-slate-50 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-400 text-[11px] truncate">
                {isCashFlowNegative
                  ? t.dashboard.spentMoreThanIncome
                  : cashFlowView.usingBaselineIncome
                  ? t.dashboard.usingBaselineHint
                  : t.dashboard.moneyRemainingHint}
              </span>
              <button
                type="button"
                onClick={() => setIsPaydayOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#E8F5F1] hover:bg-[#D5EFE7] text-[#0F5147] transition-colors cursor-pointer shrink-0"
              >
                <LuBanknote className="w-3 h-3" aria-hidden="true" />
                <span>{t.dashboard.logPayday}</span>
              </button>
            </div>
          </div>

          {/* Card 3: Savings & Investments */}
          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-3">
                <span>{t.dashboard.savingsAndInvestments}</span>
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <TargetIcon className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-1.5 my-1">
                <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  {formattedSavingsTotal}
                </span>
                <span className="text-xs font-semibold text-slate-400 uppercase">
                  {user.baseCurrency}
                </span>
              </div>

              {/* Transparent Accounts/MMFs + Goals Breakdown */}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                <span>
                  {t.dashboard.mmfsAndAccts}{" "}
                  <strong className="text-slate-800">
                    {formatMoneyWithCurrency(unifiedSavings.accountsTotal, baseCurr)}
                  </strong>{" "}
                  ({unifiedSavings.accountCount})
                </span>
                <span className="text-slate-300">&bull;</span>
                <span>
                  {t.dashboard.goalsLabel}{" "}
                  <strong className="text-[#0F5147]">
                    {formatMoneyWithCurrency(unifiedSavings.goalsTotal, baseCurr)}
                  </strong>{" "}
                  ({unifiedSavings.goalCount})
                </span>
              </div>
            </div>

            <div className="mt-3.5 pt-2.5 border-t border-slate-50 flex items-center justify-between gap-2 text-xs">
              <Link
                href="/dashboard/accounts"
                className="font-medium text-slate-500 hover:text-[#0F5147] hover:underline whitespace-nowrap text-[11px]"
              >
                {t.dashboard.addMmfLink}
              </Link>
              <Link
                href="/dashboard/goals"
                className="font-semibold text-[#0F5147] hover:underline whitespace-nowrap text-[11px]"
              >
                {t.dashboard.goalsLink} &rarr;
              </Link>
            </div>
          </div>
        </div>

        {/* Monthly Budget & Spending Envelopes Banner */}
        {currentBudget ? (
          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6 hover:shadow-sm transition-shadow">
            <div className="space-y-2.5 flex-1 max-w-2xl">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center">
                  <TargetIcon className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-900 tracking-wider uppercase">
                  {t.dashboard.monthlyBudgetEnvelopes}
                </span>
                {budgetActualNum > budgetAllocatedNum && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                    {t.dashboard.overBudget}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {currencySymbol}
                  {formatWithCommas(currentBudget.totalActualSpending)}
                </span>
                <span className="text-xs text-slate-400">
                  {t.dashboard.spentOf} {currencySymbol}
                  {formatWithCommas(currentBudget.totalAllocated)} {t.dashboard.allocatedWord}
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    budgetActualNum > budgetAllocatedNum
                      ? "bg-rose-500"
                      : budgetPercentUsed >= 80
                      ? "bg-amber-400"
                      : "bg-[#0F5147]"
                  }`}
                  style={{ width: `${budgetPercentUsed}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {budgetPercentUsed.toFixed(0)}
                  {t.dashboard.envelopeUtilized}
                </span>
                <span>
                  {Number(currentBudget.totalRemaining) >= 0 ? "+" : ""}
                  {currencySymbol}
                  {formatWithCommas(currentBudget.totalRemaining)} {t.dashboard.remainingCushion}
                </span>
              </div>
            </div>

            <Link
              href="/dashboard/budgets"
              className="inline-flex items-center gap-1.5 self-start md:self-auto bg-[#E8F5F1] hover:bg-[#D5EFE7] text-[#0F5147] px-4 py-2 rounded-full text-xs font-semibold transition-colors"
            >
              <span>{t.dashboard.manageEnvelopes} →</span>
            </Link>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-[#E5EBE8] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center shrink-0">
                <TargetIcon className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                  {t.dashboard.goalBasedBudgetPlan}
                </h4>
                <p className="text-xs text-slate-500">
                  {t.dashboard.noBudgetYetDescription}
                </p>
              </div>
            </div>

            <Link
              href="/dashboard/budgets"
              className="self-end sm:self-auto bg-[#0F5147] hover:bg-[#0C433A] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer whitespace-nowrap"
            >
              {t.dashboard.generateBudget} →
            </Link>
          </div>
        )}

        {/* Live FX Rates & Multi-Currency Desk */}
        <LiveFxOverviewCard
          baseCurrency={baseCurr}
          balancesByCurrency={balancesByCurrency}
          onOpenConverter={openConverter}
        />

        {/* Lower Main Two Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Recurring Income Baseline */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E5EBE8] p-6 shadow-xs flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-slate-900">
                    {t.dashboard.recurringIncomeBaseline}
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E8F5F1] text-[#0F5147]">
                    {displaySources.length} {t.common.active}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingIncomeSource(null);
                    setIsIncomeModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F0F9F6] hover:bg-[#E8F5F1] text-[#0F5147] border border-[#D1EFE6] transition-colors cursor-pointer shrink-0"
                >
                  <PlusIcon className="w-3 h-3" />
                  <span>{t.common.add}</span>
                </button>
              </div>
              <p className="text-xs text-slate-400 mb-5">
                {t.dashboard.recurringIncomeSubtitle}
              </p>

              {/* Source Rows */}
              {displaySources.length === 0 ? (
                <div className="py-6 text-center space-y-2 border border-dashed border-slate-200 rounded-xl">
                  <p className="text-xs text-slate-400">
                    {t.dashboard.noIncomeSources}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingIncomeSource(null);
                      setIsIncomeModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5147] hover:underline cursor-pointer"
                  >
                    <PlusIcon className="w-3 h-3" />
                    <span>{t.dashboard.addMonthlyIncome}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {displaySources.map((source, index) => {
                    const isFirst = index === 0;
                    const freqUpper = (source.frequency || "MONTHLY").toUpperCase();
                    const freqText =
                      freqUpper === "BIWEEKLY"
                        ? t.dashboard.freqBiweekly
                        : freqUpper === "WEEKLY" || freqUpper === "WEEEKLY"
                        ? t.dashboard.freqWeekly
                        : freqUpper === "QUARTERLY"
                        ? t.dashboard.freqQuarterly
                        : freqUpper === "ANNUALLY"
                        ? t.dashboard.freqAnnually
                        : freqUpper === "IRREGULAR"
                        ? t.dashboard.freqIrregular
                        : t.dashboard.freqMonthly;

                    return (
                      <div
                        key={source.id}
                        className="flex items-center justify-between gap-3 py-2 border-b border-slate-50 last:border-0"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              isFirst ? "bg-[#E8F5F1] text-[#0F5147]" : "bg-orange-50 text-amber-600"
                            }`}
                          >
                            {isFirst ? (
                              <BriefcaseIcon className="w-4 h-4" />
                            ) : (
                              <LaptopIcon className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                              {source.name}
                            </div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                              <span>{source.currency || user.baseCurrency}</span>
                              <span>•</span>
                              <span>{freqText}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-sm font-bold text-[#0F5147]">
                            +{formatMoneyWithCurrency(String(source.amount ?? "0"), source.currency)}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingIncomeSource({
                                id: source.id,
                                name: source.name,
                                amount: formatAmount(toDecimal(String(source.amount ?? "0"))),
                                currency: source.currency,
                                frequency: source.frequency,
                              });
                              setIsIncomeModalOpen(true);
                            }}
                            aria-label={`Edit ${source.name}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#0F5147] hover:bg-[#E8F5F1] transition-colors cursor-pointer"
                          >
                            <LuPencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Monthly Total Card */}
            <div className="mt-7 rounded-xl bg-[#F0F9F6] border border-[#D1EFE6] p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center">
                    <TrendUpIcon className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-700">
                    {t.dashboard.monthlyTotal} ({baseCurr})
                  </span>
                </div>
                <div className="text-sm font-bold text-[#0F5147]">
                  {formattedMonthlyTotal}{" "}
                  <span className="text-[11px] font-normal text-slate-500">
                    {t.dashboard.perMonth}
                  </span>
                </div>
              </div>
              {(hasIrregularIncome || foreignIncomeCount > 0) && (
                <p className="text-[10px] text-slate-500 pl-9">
                  {hasIrregularIncome ? t.dashboard.irregularBufferNote : ""}
                  {foreignIncomeCount > 0
                    ? `+ ${foreignIncomeCount} ${
                        foreignIncomeCount === 1
                          ? t.dashboard.foreignSourcesNoteSingle
                          : t.dashboard.foreignSourcesNotePlural
                      }`
                    : ""}
                </p>
              )}
            </div>
          </div>

          {/* Right Column: Empty State or Transactions list */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5EBE8] p-8 sm:p-12 shadow-xs flex flex-col items-center justify-center text-center">
            {transactions.length === 0 ? (
              <>
                {/* Empty Illustration with layered icons */}
                <EmptyIllustration className="mb-6" />

                <h3 className="text-lg sm:text-xl font-bold text-slate-900 max-w-md">
                  {t.dashboard.emptyTxTitle}
                </h3>

                <p className="text-xs sm:text-sm text-slate-500 mt-2.5 max-w-md leading-relaxed">
                  {t.dashboard.emptyTxBody}
                </p>

                {/* Main CTA: Log transaction button */}
                <button
                  type="button"
                  onClick={() => setIsAddTransactionOpen(true)}
                  className="mt-6 inline-flex items-center gap-2 bg-[#0F5147] hover:bg-[#0C433A] text-white px-6 py-2.5 rounded-full text-xs sm:text-sm font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer"
                >
                  <PlusIcon className="w-4 h-4" />
                  <span>{t.dashboard.logFirstTransaction}</span>
                </button>

                {/* Secondary navigation links */}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/dashboard/accounts"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200/60 transition-colors"
                  >
                    <LuWallet className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                    <span>{t.dashboard.manageAccounts}</span>
                  </Link>
                  <Link
                    href="/dashboard/insights"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200/60 transition-colors"
                  >
                    <LuSparkles className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                    <span>{t.dashboard.viewMonthlyInsights}</span>
                  </Link>
                </div>
              </>
            ) : (
              <div className="w-full text-left">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900">
                    {t.dashboard.recentTransactions}
                  </h3>
                  <div className="flex items-center gap-3">
                    <Link
                      href="/dashboard/transactions"
                      className="text-xs font-medium text-slate-500 hover:text-[#0F5147] hover:underline"
                    >
                      {t.common.viewAll} &rarr;
                    </Link>
                    <button
                      type="button"
                      onClick={() => setIsAddTransactionOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5147] hover:underline"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                      <span>{t.common.addNew}</span>
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {transactions.slice(0, 6).map((tx) => (
                    <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                            {tx.description}
                          </p>
                          {tx.category?.name ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F0F9F6] text-[#0F5147] border border-[#D1EFE6]">
                              {tx.category.name}
                            </span>
                          ) : tx.type === "EXPENSE" ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500">
                              {t.common.uncategorized}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {formatDate(tx.date, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}{" "}
                          •{" "}
                          {tx.type === "TRANSFER" && tx.transferAccount
                            ? `${tx.account?.name || "Source"} → ${tx.transferAccount.name}`
                            : tx.account?.name || "Account"}
                        </p>
                      </div>
                      <div
                        className={`text-xs sm:text-sm font-bold shrink-0 ${
                          tx.type === "INCOME"
                            ? "text-[#0F5147]"
                            : tx.type === "TRANSFER"
                            ? "text-sky-700"
                            : "text-slate-800"
                        }`}
                      >
                        {tx.type === "INCOME" ? "+" : tx.type === "TRANSFER" ? "↔ " : "-"}
                        {formatMoneyWithCurrency(String(tx.amount), tx.currency)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Audit Bar */}
        <div className="rounded-xl bg-[#FEF9EE] border border-[#FDE68A] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <LuLightbulb className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <span>
              <strong>{t.dashboard.deterministicLedgerTitle}</strong>{" "}
              {t.dashboard.deterministicLedgerBody}
            </span>
          </div>
          <Link
            href="/dashboard/insights"
            className="font-medium text-[#0F5147] hover:underline whitespace-nowrap self-end sm:self-auto"
          >
            {t.dashboard.inspectAudits} &rarr;
          </Link>
        </div>
      </main>

      {/* Add Transaction Modal */}
      <AddTransactionModal
        isOpen={isAddTransactionOpen}
        onClose={() => {
          setIsAddTransactionOpen(false);
          router.refresh();
        }}
        accounts={accounts}
        defaultCurrency={user.baseCurrency}
      />

      {/* Live FX Currency Converter Modal */}
      <CurrencyConverterModal
        isOpen={converterState.isOpen}
        onClose={() => setConverterState((prev) => ({ ...prev, isOpen: false }))}
        initialFrom={converterState.from}
        initialTo={converterState.to}
        initialAmount={converterState.amount}
      />

      {/* Add / Edit Recurring Income Source Modal */}
      <IncomeSourceModal
        isOpen={isIncomeModalOpen}
        source={editingIncomeSource}
        defaultCurrency={baseCurr}
        onClose={() => {
          setIsIncomeModalOpen(false);
          setEditingIncomeSource(null);
        }}
        onSaved={(msg) => {
          setIsIncomeModalOpen(false);
          setEditingIncomeSource(null);
          showNotice(msg);
          router.refresh();
        }}
      />

      {/* 1-Click Log Payday Modal */}
      <LogPaydayModal
        isOpen={isPaydayOpen}
        baseCurrency={baseCurr}
        incomeSources={incomeSources}
        accounts={accounts}
        defaultAmount={formatAmount(monthlyTotalDecimal)}
        onClose={() => setIsPaydayOpen(false)}
        onLogged={(msg) => {
          setIsPaydayOpen(false);
          showNotice(msg);
          router.refresh();
        }}
      />
    </div>
  );
}

