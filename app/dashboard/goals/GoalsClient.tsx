"use client";

import React, { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import {
  LuShieldCheck,
  LuPiggyBank,
  LuTrendingUp,
  LuCreditCard,
  LuTarget,
  LuPlus,
  LuCalendar,
  LuArchive,
  LuHistory,
  LuCircleAlert,
  LuCircleCheck,
  LuClock,
  LuX,
  LuChevronDown,
  LuChevronUp,
  LuSparkles,
  LuWallet,
} from "react-icons/lu";
import { Header } from "@/components/Header";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { Account, Currency, GoalType } from "@/lib/generated/prisma/client";
import type { ComputedGoalProgress, GoalStatus } from "@/lib/finance/goals";
import type { SerializedGoalContribution } from "@/services/goal/goal";
import { formatAmount, formatMoneyWithCurrency, getCurrencySymbol, toDecimal } from "@/lib/finance/money";
import {
  createGoalAction,
  addGoalContributionAction,
  archiveGoalAction,
} from "@/app/goals/actions";

const CURRENCIES: readonly Currency[] = ["KES", "EUR", "USD", "GBP"];

const GOAL_TYPE_OPTIONS: ReadonlyArray<{
  value: GoalType;
  label: string;
  shortLabel: string;
}> = [
  { value: "EMERGENCY_FUND", label: "Emergency Fund", shortLabel: "Emergency" },
  { value: "SAVINGS", label: "Savings", shortLabel: "Savings" },
  { value: "INVESTMENT", label: "Investment", shortLabel: "Investment" },
  { value: "DEBT_PAYOFF", label: "Debt Payoff", shortLabel: "Debt" },
  { value: "CUSTOM", label: "Custom Goal", shortLabel: "Custom" },
];

const POSITIVE_AMOUNT_REGEX = /^\d+(\.\d{1,2})?$/;

function useNativeDialog(
  dialogRef: React.RefObject<HTMLDialogElement>,
  isOpen: boolean,
  allowLightDismiss: boolean
) {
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
    if (!allowLightDismiss) return;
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
  }, [dialogRef, allowLightDismiss]);
}

function getGoalTypeMeta(type: GoalType) {
  switch (type) {
    case "EMERGENCY_FUND":
      return {
        label: "Emergency Fund",
        icon: LuShieldCheck,
        badgeClass: "bg-emerald-50 text-[#0F5147] border-emerald-200/80",
        iconBg: "bg-[#E8F5F1] text-[#0F5147]",
      };
    case "INVESTMENT":
      return {
        label: "Investment",
        icon: LuTrendingUp,
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200/80",
        iconBg: "bg-sky-50 text-sky-600",
      };
    case "DEBT_PAYOFF":
      return {
        label: "Debt Payoff",
        icon: LuCreditCard,
        badgeClass: "bg-amber-50 text-amber-800 border-amber-200/80",
        iconBg: "bg-amber-50 text-amber-600",
      };
    case "CUSTOM":
      return {
        label: "Custom Goal",
        icon: LuTarget,
        badgeClass: "bg-violet-50 text-violet-700 border-violet-200/80",
        iconBg: "bg-violet-50 text-violet-600",
      };
    case "SAVINGS":
    default:
      return {
        label: "Savings",
        icon: LuPiggyBank,
        badgeClass: "bg-teal-50 text-teal-800 border-teal-200/80",
        iconBg: "bg-teal-50 text-teal-700",
      };
  }
}

function getStatusBadge(status: GoalStatus) {
  switch (status) {
    case "COMPLETED":
      return {
        label: "Completed",
        className: "bg-emerald-50 text-emerald-700 border-emerald-200",
        barColor: "bg-emerald-600",
      };
    case "AHEAD":
      return {
        label: "Ahead of Pace",
        className: "bg-[#E8F5F1] text-[#0F5147] border-[#D1EFE6]",
        barColor: "bg-[#0F5147]",
      };
    case "ON_TRACK":
      return {
        label: "On Track",
        className: "bg-sky-50 text-sky-700 border-sky-200",
        barColor: "bg-sky-600",
      };
    case "BEHIND":
      return {
        label: "Behind Pace",
        className: "bg-amber-50 text-amber-800 border-amber-200",
        barColor: "bg-amber-500",
      };
    case "OVERDUE":
      return {
        label: "Overdue",
        className: "bg-rose-50 text-rose-700 border-rose-200",
        barColor: "bg-rose-500",
      };
  }
}

function defaultTargetDateInput(): string {
  const dt = new Date();
  dt.setMonth(dt.getMonth() + 6);
  return dt.toISOString().slice(0, 10);
}

interface GoalsClientProps {
  user: {
    name: string;
    baseCurrency: Currency;
  };
  accounts: Account[];
  goals: ComputedGoalProgress[];
  contributions: SerializedGoalContribution[];
  selectedCurrency: Currency;
}

export function GoalsClient({
  user,
  accounts,
  goals,
  contributions,
  selectedCurrency,
}: GoalsClientProps) {
  const router = useRouter();
  const { t, formatDate } = useLanguage();
  const [activeCurrency, setActiveCurrency] = useState<Currency>(selectedCurrency);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [contribGoal, setContribGoal] = useState<ComputedGoalProgress | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ComputedGoalProgress | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  useEffect(() => {
    setActiveCurrency(selectedCurrency);
  }, [selectedCurrency]);

  // Count goals per currency for pills
  const countsByCurrency = useMemo(() => {
    const counts: Record<Currency, number> = { KES: 0, EUR: 0, USD: 0, GBP: 0 };
    for (const g of goals) {
      counts[g.currency] = (counts[g.currency] ?? 0) + 1;
    }
    return counts;
  }, [goals]);

  const filteredGoals = useMemo(
    () => goals.filter((g) => g.currency === activeCurrency),
    [goals, activeCurrency]
  );

  const contributionsByGoal = useMemo(() => {
    const map = new Map<string, SerializedGoalContribution[]>();
    for (const row of contributions) {
      const list = map.get(row.goalId) ?? [];
      list.push(row);
      map.set(row.goalId, list);
    }
    return map;
  }, [contributions]);

  // Strictly isolated currency summary math via Decimal.js
  const summary = useMemo(() => {
    let totalSaved = new Decimal(0);
    let totalTarget = new Decimal(0);
    let totalRemaining = new Decimal(0);
    let totalMonthlyRequired = new Decimal(0);
    let completedCount = 0;
    let needsAttentionCount = 0;

    for (const g of filteredGoals) {
      totalSaved = totalSaved.plus(toDecimal(g.currentAmount));
      totalTarget = totalTarget.plus(toDecimal(g.targetAmount));
      totalRemaining = totalRemaining.plus(toDecimal(g.remainingAmount));
      if (g.status === "COMPLETED") {
        completedCount += 1;
      } else {
        totalMonthlyRequired = totalMonthlyRequired.plus(toDecimal(g.requiredMonthlyContribution));
        if (g.status === "BEHIND" || g.status === "OVERDUE") {
          needsAttentionCount += 1;
        }
      }
    }

    const overallPercent = totalTarget.gt(0)
      ? Decimal.min(new Decimal(100), totalSaved.div(totalTarget).mul(100)).toFixed(1)
      : "0.0";

    return {
      totalSaved: formatAmount(totalSaved),
      totalTarget: formatAmount(totalTarget),
      totalRemaining: formatAmount(totalRemaining),
      totalMonthlyRequired: formatAmount(totalMonthlyRequired),
      overallPercent,
      completedCount,
      needsAttentionCount,
    };
  }, [filteredGoals]);

  function handleSwitchCurrency(curr: Currency) {
    setActiveCurrency(curr);
    router.replace(`/dashboard/goals?currency=${curr}`, { scroll: false });
  }

  function toggleHistory(goalId: string) {
    setExpandedHistoryIds((prev) => ({ ...prev, [goalId]: !prev[goalId] }));
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-800 flex flex-col">
      <Header
        userName={user.name || "User"}
        accounts={accounts}
        defaultCurrency={user.baseCurrency}
      />

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-8 py-8 flex-1 flex flex-col gap-7">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
              <LuTarget className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.goals.eyebrow}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {t.goals.title}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {t.goals.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Currency Filter Pills */}
            <div
              role="group"
              aria-label="Filter goals by currency"
              className="inline-flex items-center rounded-full bg-white border border-[#E5EBE8] p-1 shadow-2xs"
            >
              {CURRENCIES.map((curr) => {
                const isActive = activeCurrency === curr;
                const count = countsByCurrency[curr];
                return (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => handleSwitchCurrency(curr)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? "bg-[#0F5147] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    <span>{curr}</span>
                    {count > 0 && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex items-center gap-1.5 bg-[#0F5147] hover:bg-[#0C433A] text-white px-4 py-2.5 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer"
            >
              <LuPlus className="w-4 h-4" aria-hidden="true" />
              <span>{t.goals.newGoal}</span>
            </button>
          </div>
        </div>

        {/* Transient Success Banner */}
        {bannerMessage && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-[#F0F9F6] border border-[#D1EFE6] px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#0F5147]"
          >
            <div className="flex items-center gap-2 font-medium">
              <LuCircleCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{bannerMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <LuX className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Top 3 Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Saved Toward Goals */}
          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-3">
              <span>
                {t.goals.totalSaved} ({activeCurrency})
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center">
                <LuPiggyBank className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {formatMoneyWithCurrency(summary.totalSaved, activeCurrency)}
            </div>
            <div className="mt-3 text-xs text-slate-500 flex items-center justify-between">
              <span>
                of {formatMoneyWithCurrency(summary.totalTarget, activeCurrency)} target
              </span>
              <span className="font-semibold text-[#0F5147]">{summary.overallPercent}%</span>
            </div>
          </div>

          {/* Remaining to Target */}
          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-3">
              <span>Remaining to Target</span>
              <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <LuWallet className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {formatMoneyWithCurrency(summary.totalRemaining, activeCurrency)}
            </div>
            <div className="mt-3 text-xs text-slate-500">
              {filteredGoals.length} active goal{filteredGoals.length === 1 ? "" : "s"} &bull;{" "}
              {summary.completedCount} completed
            </div>
          </div>

          {/* Required Monthly Pace */}
          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-3">
              <span>{t.goals.monthlyRequired}</span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <LuCalendar className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                {formatMoneyWithCurrency(summary.totalMonthlyRequired, activeCurrency)}
              </span>
              <span className="text-xs font-semibold text-slate-400">/ mo</span>
            </div>
            <div className="mt-3 text-xs text-slate-500">
              {summary.needsAttentionCount > 0 ? (
                <span className="text-amber-700 font-medium">
                  {summary.needsAttentionCount} goal{summary.needsAttentionCount === 1 ? "" : "s"}{" "}
                  behind or overdue
                </span>
              ) : (
                <span>All active {activeCurrency} goals are on track</span>
              )}
            </div>
          </div>
        </div>

        {/* Goals Grid or Empty State */}
        {filteredGoals.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-10 sm:p-14 text-center flex flex-col items-center justify-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center mb-4">
              <LuTarget className="w-7 h-7" aria-hidden="true" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              No {activeCurrency} goals yet
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-md leading-relaxed">
              Create an emergency fund, savings target, or investment milestone in {activeCurrency}.
              Finance OS calculates your exact monthly pace and links seamlessly with your budget
              envelopes.
            </p>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="mt-6 inline-flex items-center gap-2 bg-[#0F5147] hover:bg-[#0C433A] text-white px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer"
            >
              <LuPlus className="w-4 h-4" aria-hidden="true" />
              <span>Create Your First {activeCurrency} Goal</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {filteredGoals.map((goal) => {
              const typeMeta = getGoalTypeMeta(goal.type);
              const TypeIcon = typeMeta.icon;
              const statusMeta = getStatusBadge(goal.status);
              const percentNum = Math.min(100, Math.max(0, Number(goal.percentComplete)));
              const goalContribs = contributionsByGoal.get(goal.goalId) ?? [];
              const isHistoryOpen = Boolean(expandedHistoryIds[goal.goalId]);
              const historyPanelId = `goal-history-${goal.goalId}`;
              const formattedDeadline = formatDate(goal.targetDate, {
                month: "short",
                day: "numeric",
                year: "numeric",
              });

              return (
                <article
                  key={goal.goalId}
                  className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${typeMeta.iconBg}`}
                        >
                          <TypeIcon className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-slate-900 leading-snug">
                            {goal.name}
                          </h2>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.label}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <LuCalendar className="w-3 h-3" aria-hidden="true" />
                              Target: {formattedDeadline}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    {/* Amounts & Progress */}
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2 flex-wrap">
                        <div>
                          <span className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                            {formatMoneyWithCurrency(goal.currentAmount, goal.currency)}
                          </span>
                          <span className="text-xs text-slate-400 ml-1.5">
                            of {formatMoneyWithCurrency(goal.targetAmount, goal.currency)}
                          </span>
                        </div>
                        <span className="text-sm font-bold text-[#0F5147]">
                          {goal.percentComplete}%
                        </span>
                      </div>

                      <div className="relative w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                        <progress
                          value={percentNum}
                          max={100}
                          aria-label={`${goal.name} completion progress`}
                          className="visually-hidden"
                        />
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${statusMeta.barColor}`}
                          style={{ width: `${percentNum}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span>
                          Remaining:{" "}
                          <strong className="text-slate-700">
                            {formatMoneyWithCurrency(goal.remainingAmount, goal.currency)}
                          </strong>
                        </span>
                        <span>
                          {goal.status === "COMPLETED" ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <LuSparkles className="w-3 h-3" aria-hidden="true" />
                              Target reached
                            </span>
                          ) : (
                            <>
                              Required:{" "}
                              <strong className="text-[#0F5147]">
                                {formatMoneyWithCurrency(
                                  goal.requiredMonthlyContribution,
                                  goal.currency
                                )}
                                /mo
                              </strong>{" "}
                              ({goal.monthsRemaining} mo left)
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Deterministic Assumptions Box */}
                    {goal.assumptions.length > 0 && (
                      <div className="rounded-xl bg-[#F8FAF9] border border-[#E5EBE8] px-3.5 py-2.5 space-y-1 text-[11px] text-slate-600">
                        {goal.assumptions.map((note, idx) => (
                          <p key={idx} className="leading-relaxed">
                            {note}
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Collapsible Contribution History */}
                    {isHistoryOpen && (
                      <div
                        id={historyPanelId}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                          <span>Contribution Ledger</span>
                          <span>
                            Starting:{" "}
                            {formatMoneyWithCurrency(goal.startingAmount, goal.currency)}
                          </span>
                        </div>
                        {goalContribs.length === 0 ? (
                          <p className="text-xs text-slate-400 py-2 text-center">
                            No contributions logged yet.
                          </p>
                        ) : (
                          <ul className="divide-y divide-slate-200/60 max-h-48 overflow-y-auto">
                            {goalContribs.map((c) => (
                              <li
                                key={c.id}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div>
                                  <div className="font-medium text-slate-800">
                                    {c.note || "Goal contribution"}
                                  </div>
                                  <div className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                                    <LuClock className="w-3 h-3" aria-hidden="true" />
                                    {new Intl.DateTimeFormat("en-US", {
                                      month: "short",
                                      day: "numeric",
                                      year: "numeric",
                                    }).format(new Date(c.contributedAt))}
                                  </div>
                                </div>
                                <span className="font-bold text-[#0F5147] shrink-0">
                                  +{formatMoneyWithCurrency(c.amount, c.currency)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Footer Actions */}
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setContribGoal(goal)}
                        className="inline-flex items-center gap-1.5 bg-[#E8F5F1] hover:bg-[#D5EFE7] text-[#0F5147] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <LuPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Log Contribution</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleHistory(goal.goalId)}
                        aria-expanded={isHistoryOpen}
                        aria-controls={historyPanelId}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <LuHistory className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>History ({goalContribs.length})</span>
                        {isHistoryOpen ? (
                          <LuChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <LuChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setArchiveTarget(goal)}
                      aria-label={`Archive ${goal.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <LuArchive className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Archive</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Create Goal Modal */}
      <CreateGoalModal
        isOpen={isCreateOpen}
        defaultCurrency={activeCurrency}
        onClose={() => setIsCreateOpen(false)}
        onCreated={(name, currency) => {
          setIsCreateOpen(false);
          setBannerMessage(`Created "${name}" (${currency}) goal.`);
          if (currency !== activeCurrency) {
            handleSwitchCurrency(currency);
          }
          router.refresh();
        }}
      />

      {/* Log Contribution Modal */}
      <AddContributionModal
        goal={contribGoal}
        onClose={() => setContribGoal(null)}
        onRecorded={(goalName, amount, currency) => {
          setContribGoal(null);
          setBannerMessage(
            `Logged ${formatMoneyWithCurrency(amount, currency)} toward "${goalName}".`
          );
          router.refresh();
        }}
      />

      {/* Archive Confirmation Modal */}
      <ArchiveGoalDialog
        goal={archiveTarget}
        onClose={() => setArchiveTarget(null)}
        onArchived={(goalName) => {
          setArchiveTarget(null);
          setBannerMessage(`Archived "${goalName}".`);
          router.refresh();
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Create Goal Native Modal Dialog                                            */
/* -------------------------------------------------------------------------- */

function CreateGoalModal({
  isOpen,
  defaultCurrency,
  onClose,
  onCreated,
}: {
  isOpen: boolean;
  defaultCurrency: Currency;
  onClose: () => void;
  onCreated: (name: string, currency: Currency) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const nameId = useId();
  const targetId = useId();
  const startingId = useId();
  const dateId = useId();
  const typeGroupName = useId();
  const currGroupName = useId();

  const [name, setName] = useState("");
  const [type, setType] = useState<GoalType>("SAVINGS");
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [targetAmount, setTargetAmount] = useState("");
  const [startingAmount, setStartingAmount] = useState("");
  const [targetDate, setTargetDate] = useState(defaultTargetDateInput);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useNativeDialog(dialogRef, isOpen, true);

  useEffect(() => {
    if (isOpen) {
      setName("");
      setType("SAVINGS");
      setCurrency(defaultCurrency);
      setTargetAmount("");
      setStartingAmount("");
      setTargetDate(defaultTargetDateInput());
      setError(null);
    }
  }, [isOpen, defaultCurrency]);

  function handleClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedTarget = targetAmount.trim();
    const trimmedStart = startingAmount.trim();

    if (!trimmedName) {
      setError("Goal name is required.");
      nameInputRef.current?.focus();
      return;
    }
    if (!POSITIVE_AMOUNT_REGEX.test(trimmedTarget) || Number(trimmedTarget) <= 0) {
      setError("Enter a target amount greater than zero (up to 2 decimal places).");
      return;
    }
    if (trimmedStart !== "" && !POSITIVE_AMOUNT_REGEX.test(trimmedStart)) {
      setError("Starting amount must be a valid non-negative number (up to 2 decimal places).");
      return;
    }
    if (!targetDate) {
      setError("Choose a target date.");
      return;
    }

    const formData = new FormData();
    formData.set("name", trimmedName);
    formData.set("type", type);
    formData.set("currency", currency);
    formData.set("targetAmount", trimmedTarget);
    formData.set("startingAmount", trimmedStart || "0");
    formData.set("targetDate", targetDate);

    startTransition(async () => {
      const res = await createGoalAction({}, formData);
      if (res.error) {
        setError(res.error);
      } else {
        onCreated(trimmedName, currency);
      }
    });
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={handleClose}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-[#E5EBE8] bg-white p-0 text-slate-800 shadow-2xl"
    >
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
              NEW FINANCIAL TARGET
            </div>
            <h1 id={headingId} className="text-xl font-bold text-slate-900 tracking-tight">
              Create Financial Goal
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Set a target and deadline — Finance OS computes your exact monthly pace.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close create goal modal"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <LuX className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Goal Name */}
          <div>
            <label htmlFor={nameId} className="block text-xs font-semibold text-slate-700 mb-1.5">
              Goal Name <span aria-hidden="true" className="text-rose-500">*</span>
            </label>
            <input
              ref={nameInputRef}
              id={nameId}
              name="name"
              type="text"
              autoFocus
              required
              maxLength={100}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. 6-Month Emergency Fund or Laptop Upgrade"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147]"
            />
          </div>

          {/* Goal Type Radio Group (5 options) */}
          <fieldset>
            <legend className="text-xs font-semibold text-slate-700 mb-2">Goal Category</legend>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {GOAL_TYPE_OPTIONS.map((opt) => {
                const radioId = `${typeGroupName}-${opt.value}`;
                const checked = type === opt.value;
                return (
                  <div key={opt.value} className="relative">
                    <input
                      id={radioId}
                      type="radio"
                      name={typeGroupName}
                      value={opt.value}
                      checked={checked}
                      onChange={() => setType(opt.value)}
                      className="visually-hidden peer"
                    />
                    <label
                      htmlFor={radioId}
                      className={`flex items-center justify-center min-h-[44px] rounded-xl border px-2 py-2 text-center text-[11px] font-semibold cursor-pointer transition-all peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0F5147] ${
                        checked
                          ? "bg-[#0F5147] text-white border-[#0F5147]"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {opt.shortLabel}
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          {/* Currency Radio Group (4 options) */}
          <fieldset>
            <legend className="text-xs font-semibold text-slate-700 mb-2">Currency</legend>
            <div className="grid grid-cols-4 gap-2">
              {CURRENCIES.map((curr) => {
                const radioId = `${currGroupName}-${curr}`;
                const checked = currency === curr;
                return (
                  <div key={curr} className="relative">
                    <input
                      id={radioId}
                      type="radio"
                      name={currGroupName}
                      value={curr}
                      checked={checked}
                      onChange={() => setCurrency(curr)}
                      className="visually-hidden peer"
                    />
                    <label
                      htmlFor={radioId}
                      className={`flex items-center justify-center min-h-[44px] rounded-xl border px-2 py-2 text-xs font-bold cursor-pointer transition-all peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0F5147] ${
                        checked
                          ? "bg-[#0F5147] text-white border-[#0F5147]"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {curr}
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          {/* Target & Starting Amounts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={targetId}
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Target Amount ({currency}) <span aria-hidden="true" className="text-rose-500">*</span>
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3.5 text-xs font-semibold text-slate-500"
                >
                  {getCurrencySymbol(currency).trim()}
                </span>
                <input
                  id={targetId}
                  name="targetAmount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  value={targetAmount}
                  onChange={(e) => {
                    setTargetAmount(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="150000"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-12 pr-3 py-2.5 text-base font-semibold text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={startingId}
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Starting Amount (optional)
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3.5 text-xs font-semibold text-slate-500"
                >
                  {getCurrencySymbol(currency).trim()}
                </span>
                <input
                  id={startingId}
                  name="startingAmount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={startingAmount}
                  onChange={(e) => {
                    setStartingAmount(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="0.00"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-12 pr-3 py-2.5 text-base font-semibold text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147]"
                />
              </div>
            </div>
          </div>

          {/* Target Date */}
          <div>
            <label htmlFor={dateId} className="block text-xs font-semibold text-slate-700 mb-1.5">
              Target Date <span aria-hidden="true" className="text-rose-500">*</span>
            </label>
            <input
              id={dateId}
              name="targetDate"
              type="date"
              required
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-center gap-2"
            >
              <LuCircleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F5147] hover:bg-[#0C433A] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-60"
            >
              {isPending ? "Creating..." : "Create Goal"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Add Contribution Native Modal Dialog                                       */
/* -------------------------------------------------------------------------- */

function AddContributionModal({
  goal,
  onClose,
  onRecorded,
}: {
  goal: ComputedGoalProgress | null;
  onClose: () => void;
  onRecorded: (goalName: string, amount: string, currency: Currency) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const amountId = useId();
  const dateId = useId();
  const noteId = useId();

  const [amount, setAmount] = useState("");
  const [contributedAt, setContributedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isOpen = Boolean(goal);
  useNativeDialog(dialogRef, isOpen, true);

  useEffect(() => {
    if (goal) {
      setAmount("");
      setContributedAt(new Date().toISOString().slice(0, 10));
      setNote("");
      setError(null);
    }
  }, [goal]);

  function handleClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose();
  }

  // Live deterministic projection via Decimal.js
  const preview = useMemo(() => {
    if (!goal || !POSITIVE_AMOUNT_REGEX.test(amount.trim())) return null;
    try {
      const addDec = toDecimal(amount.trim());
      if (addDec.lte(0)) return null;
      const nextCurrent = toDecimal(goal.currentAmount).plus(addDec);
      const targetDec = toDecimal(goal.targetAmount);
      const nextPercent = targetDec.gt(0)
        ? Decimal.min(new Decimal(100), nextCurrent.div(targetDec).mul(100)).toFixed(1)
        : "100.0";
      return {
        nextCurrent: formatAmount(nextCurrent),
        nextPercent,
      };
    } catch {
      return null;
    }
  }, [goal, amount]);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!goal) return;
    setError(null);

    const trimmed = amount.trim();
    if (!POSITIVE_AMOUNT_REGEX.test(trimmed) || Number(trimmed) <= 0) {
      setError("Enter a valid contribution amount greater than zero.");
      amountInputRef.current?.focus();
      return;
    }

    const formData = new FormData();
    formData.set("goalId", goal.goalId);
    formData.set("currency", goal.currency);
    formData.set("amount", trimmed);
    if (contributedAt) formData.set("contributedAt", contributedAt);
    if (note.trim()) formData.set("note", note.trim());

    startTransition(async () => {
      const res = await addGoalContributionAction({}, formData);
      if (res.error) {
        setError(res.error);
      } else {
        onRecorded(goal.name, trimmed, goal.currency);
      }
    });
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={handleClose}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-[#E5EBE8] bg-white p-0 text-slate-800 shadow-2xl"
    >
      {goal && (
        <div className="p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
                LOG GOAL CONTRIBUTION ({goal.currency})
              </div>
              <h1 id={headingId} className="text-xl font-bold text-slate-900 tracking-tight">
                {goal.name}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Current: {formatMoneyWithCurrency(goal.currentAmount, goal.currency)} of{" "}
                {formatMoneyWithCurrency(goal.targetAmount, goal.currency)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close contribution modal"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <LuX className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor={amountId}
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Contribution Amount ({goal.currency}){" "}
                <span aria-hidden="true" className="text-rose-500">*</span>
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3.5 text-xs font-semibold text-slate-500"
                >
                  {getCurrencySymbol(goal.currency).trim()}
                </span>
                <input
                  ref={amountInputRef}
                  id={amountId}
                  name="amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  autoFocus
                  required
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={goal.requiredMonthlyContribution}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-12 pr-3 py-2.5 text-base font-semibold text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147]"
                />
              </div>
            </div>

            {preview && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl bg-[#F0F9F6] border border-[#D1EFE6] px-4 py-3 flex items-center justify-between text-xs text-[#0F5147]"
              >
                <span>New goal balance:</span>
                <span className="font-bold">
                  {formatMoneyWithCurrency(preview.nextCurrent, goal.currency)} (
                  {preview.nextPercent}%)
                </span>
              </div>
            )}

            <div>
              <label htmlFor={dateId} className="block text-xs font-semibold text-slate-700 mb-1.5">
                Date
              </label>
              <input
                id={dateId}
                name="contributedAt"
                type="date"
                value={contributedAt}
                onChange={(e) => setContributedAt(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147]"
              />
            </div>

            <div>
              <label htmlFor={noteId} className="block text-xs font-semibold text-slate-700 mb-1.5">
                Note (optional)
              </label>
              <input
                id={noteId}
                name="note"
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Monthly MMF transfer"
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147]"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-center gap-2"
              >
                <LuCircleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F5147] hover:bg-[#0C433A] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-60"
              >
                {isPending ? "Saving..." : "Record Contribution"}
              </button>
            </div>
          </form>
        </div>
      )}
    </dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Archive Goal Confirmation Dialog (safe autofocus on Cancel)                */
/* -------------------------------------------------------------------------- */

function ArchiveGoalDialog({
  goal,
  onClose,
  onArchived,
}: {
  goal: ComputedGoalProgress | null;
  onClose: () => void;
  onArchived: (goalName: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useNativeDialog(dialogRef, Boolean(goal), true);

  function handleClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    setError(null);
    onClose();
  }

  function handleConfirm() {
    if (!goal) return;
    setError(null);
    startTransition(async () => {
      const res = await archiveGoalAction(goal.goalId);
      if (res.error) {
        setError(res.error);
      } else {
        onArchived(goal.name);
      }
    });
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={handleClose}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-[#E5EBE8] bg-white p-6 text-slate-800 shadow-2xl"
    >
      {goal && (
        <div className="space-y-4">
          <div>
            <h1 id={headingId} className="text-lg font-bold text-slate-900">
              Archive &ldquo;{goal.name}&rdquo;?
            </h1>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              This goal will be hidden from your active goals list and excluded from future
              automated budget pacing. Historical contributions stay preserved in the database.
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              autoFocus
              onClick={() => dialogRef.current?.close()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Keep Goal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleConfirm}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {isPending ? "Archiving..." : "Archive Goal"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
