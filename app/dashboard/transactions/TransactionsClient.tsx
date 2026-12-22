"use client";

import React, { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import {
  LuSearch,
  LuFilter,
  LuPencil,
  LuTrash2,
  LuPlus,
  LuArrowUpRight,
  LuArrowDownLeft,
  LuArrowLeftRight,
  LuX,
  LuCircleCheck,
  LuCircleAlert,
  LuReceipt,
  LuRotateCcw,
} from "react-icons/lu";
import { Header } from "@/components/Header";
import { AddTransactionModal } from "@/components/AddTransactionModal";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type {
  Account,
  Category,
  Currency,
  TransactionType,
} from "@/lib/generated/prisma/client";
import {
  formatAmount,
  formatMoneyWithCurrency,
  getCurrencySymbol,
  toDecimal,
} from "@/lib/finance/money";
import {
  updateTransactionAction,
  updateTransactionCategoryAction,
  deleteTransactionAction,
} from "@/app/transactions/actions";

const CURRENCIES: readonly Currency[] = ["KES", "EUR", "USD", "GBP"];

const TX_TYPE_OPTIONS: ReadonlyArray<{ value: TransactionType; label: string }> = [
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfer" },
  { value: "INVESTMENT_CONTRIBUTION", label: "Investment" },
  { value: "WITHDRAWAL", label: "Withdrawal" },
  { value: "REFUND", label: "Refund" },
];

const POSITIVE_AMOUNT_REGEX = /^\d+(\.\d{1,2})?$/;

export interface LedgerTransactionRow {
  id: string;
  accountId: string;
  accountName: string;
  transferAccountId: string | null;
  transferAccountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  type: TransactionType;
  amount: string;
  currency: Currency;
  description: string;
  notes: string | null;
  date: string;
}

interface TransactionsClientProps {
  user: {
    name: string;
    baseCurrency: Currency;
  };
  accounts: Account[];
  categories: Category[];
  transactions: LedgerTransactionRow[];
  hasMoreOnServer: boolean;
  selectedCurrency: Currency;
}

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

function getTypeStyle(type: TransactionType) {
  switch (type) {
    case "INCOME":
      return {
        label: "Income",
        badgeClass: "bg-emerald-50 text-[#0F5147] border-emerald-200/80",
        amountClass: "text-[#0F5147]",
        prefix: "+",
      };
    case "REFUND":
      return {
        label: "Refund",
        badgeClass: "bg-teal-50 text-teal-700 border-teal-200/80",
        amountClass: "text-teal-700",
        prefix: "+",
      };
    case "TRANSFER":
      return {
        label: "Transfer",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200/80",
        amountClass: "text-sky-700",
        prefix: "↔ ",
      };
    case "INVESTMENT_CONTRIBUTION":
      return {
        label: "Investment",
        badgeClass: "bg-violet-50 text-violet-700 border-violet-200/80",
        amountClass: "text-violet-700",
        prefix: "-",
      };
    case "WITHDRAWAL":
      return {
        label: "Withdrawal",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-200/80",
        amountClass: "text-slate-800",
        prefix: "-",
      };
    case "EXPENSE":
    default:
      return {
        label: "Expense",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
        amountClass: "text-slate-900",
        prefix: "-",
      };
  }
}

export function TransactionsClient({
  user,
  accounts,
  categories,
  transactions,
  hasMoreOnServer,
  selectedCurrency,
}: TransactionsClientProps) {
  const router = useRouter();
  const tableCaptionId = useId();
  const searchInputId = useId();
  const accountFilterId = useId();
  const categoryFilterId = useId();
  const typeFilterId = useId();
  const fromDateId = useId();
  const toDateId = useId();

  const [activeCurrency, setActiveCurrency] = useState<Currency>(selectedCurrency);
  const [searchQuery, setSearchQuery] = useState("");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | TransactionType>("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const { t } = useLanguage();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<LedgerTransactionRow | null>(null);
  const [deletingTx, setDeletingTx] = useState<LedgerTransactionRow | null>(null);
  const [updatingCatTxId, setUpdatingCatTxId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    setActiveCurrency(selectedCurrency);
  }, [selectedCurrency]);

  // Count transactions per currency for pill badges
  const countsByCurrency = useMemo(() => {
    const counts: Record<Currency, number> = { KES: 0, EUR: 0, USD: 0, GBP: 0 };
    for (const tx of transactions) {
      counts[tx.currency] = (counts[tx.currency] ?? 0) + 1;
    }
    return counts;
  }, [transactions]);

  const currencyAccounts = useMemo(
    () => accounts.filter((a) => a.currency === activeCurrency),
    [accounts, activeCurrency]
  );

  // Filter rows deterministically within activeCurrency
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (tx.currency !== activeCurrency) return false;

      if (accountFilter !== "ALL") {
        if (tx.accountId !== accountFilter && tx.transferAccountId !== accountFilter) {
          return false;
        }
      }

      if (categoryFilter === "UNCATEGORIZED") {
        if (tx.categoryId !== null) return false;
      } else if (categoryFilter !== "ALL") {
        if (tx.categoryId !== categoryFilter) return false;
      }

      if (typeFilter !== "ALL" && tx.type !== typeFilter) {
        return false;
      }

      const isoDate = tx.date.slice(0, 10);
      if (fromDate && isoDate < fromDate) return false;
      if (toDate && isoDate > toDate) return false;

      if (q) {
        const haystack = [
          tx.description,
          tx.notes ?? "",
          tx.categoryName ?? "",
          tx.accountName,
          tx.transferAccountName ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    transactions,
    activeCurrency,
    accountFilter,
    categoryFilter,
    typeFilter,
    fromDate,
    toDate,
    searchQuery,
  ]);

  // Compute currency-isolated totals over filtered rows via Decimal.js
  const summary = useMemo(() => {
    let inflow = new Decimal(0);
    let outflow = new Decimal(0);
    let transfers = new Decimal(0);

    for (const tx of filteredRows) {
      const amt = toDecimal(tx.amount);
      if (tx.type === "INCOME" || tx.type === "REFUND") {
        inflow = inflow.plus(amt);
      } else if (tx.type === "TRANSFER") {
        transfers = transfers.plus(amt);
      } else {
        outflow = outflow.plus(amt);
      }
    }

    const net = inflow.minus(outflow);
    return {
      inflow: formatAmount(inflow),
      outflow: formatAmount(outflow),
      transfers: formatAmount(transfers),
      net: formatAmount(net),
      isNetPositive: net.gt(0),
    };
  }, [filteredRows]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    accountFilter !== "ALL" ||
    categoryFilter !== "ALL" ||
    typeFilter !== "ALL" ||
    fromDate !== "" ||
    toDate !== "";

  function resetFilters() {
    setSearchQuery("");
    setAccountFilter("ALL");
    setCategoryFilter("ALL");
    setTypeFilter("ALL");
    setFromDate("");
    setToDate("");
  }

  function handleCurrencySwitch(curr: Currency) {
    setActiveCurrency(curr);
    setAccountFilter("ALL");
    router.replace(`/dashboard/transactions?currency=${curr}`, { scroll: false });
  }

  async function handleInlineCategoryChange(txId: string, nextCategoryId: string) {
    setUpdatingCatTxId(txId);
    setBanner(null);
    const res = await updateTransactionCategoryAction(txId, nextCategoryId || null);
    setUpdatingCatTxId(null);
    if (res.error) {
      setBanner({ type: "error", text: res.error });
    } else {
      setBanner({ type: "success", text: t.transactions.categoryUpdated });
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-800 flex flex-col">
      <Header
        userName={user.name || "User"}
        accounts={accounts}
        defaultCurrency={user.baseCurrency}
      />

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-8 py-8 flex-1 flex flex-col gap-6">
        {/* Top Title & Currency Switcher */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
              <LuReceipt className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.transactions.eyebrow}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {t.transactions.title}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {t.transactions.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Filter transactions by currency"
              className="inline-flex items-center rounded-full bg-white border border-[#E5EBE8] p-1 shadow-2xs"
            >
              {CURRENCIES.map((curr) => {
                const isActive = activeCurrency === curr;
                const count = countsByCurrency[curr];
                return (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => handleCurrencySwitch(curr)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? "bg-[#0F5147] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    <span>{curr}</span>
                    {count > 0 && (
                      <span
                        className={`px-1.5 rounded-full text-[10px] font-bold ${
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
              onClick={() => setIsAddOpen(true)}
              className="inline-flex items-center gap-1.5 bg-[#0F5147] hover:bg-[#0C433A] text-white px-4 py-2.5 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer"
            >
              <LuPlus className="w-4 h-4" aria-hidden="true" />
              <span>{t.nav.addTransaction}</span>
            </button>
          </div>
        </div>

        {/* Status Notification Banner */}
        {banner && (
          <div
            role={banner.type === "error" ? "alert" : "status"}
            aria-live="polite"
            className={`rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs border ${
              banner.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-800"
                : "bg-[#F0F9F6] border-[#D1EFE6] text-[#0F5147]"
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              {banner.type === "error" ? (
                <LuCircleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <LuCircleCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <LuX className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* 3 Filtered Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
              <span>
                {t.transactions.inflows} ({activeCurrency})
              </span>
              <div className="w-7 h-7 rounded-lg bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center">
                <LuArrowDownLeft className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-bold text-[#0F5147] tracking-tight">
              +{formatMoneyWithCurrency(summary.inflow, activeCurrency)}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-400">
              Income &amp; refunds in current view
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
              <span>
                {t.transactions.outflows} ({activeCurrency})
              </span>
              <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                <LuArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              -{formatMoneyWithCurrency(summary.outflow, activeCurrency)}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-400">
              Expenses, withdrawals &amp; investments
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
              <span>
                {t.transactions.netFlow} ({filteredRows.length})
              </span>
              <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                <LuArrowLeftRight className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {summary.isNetPositive ? "+" : ""}
              {formatMoneyWithCurrency(summary.net, activeCurrency)}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-400">
              Transfers excluded from net ({formatMoneyWithCurrency(summary.transfers, activeCurrency)})
            </div>
          </div>
        </div>

        {/* Semantic <search> Filter Bar */}
        <search className="bg-white rounded-2xl border border-[#E5EBE8] p-4 sm:p-5 shadow-xs">
          <form
            onSubmit={(e) => e.preventDefault()}
            aria-label="Filter transactions"
            className="space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <LuFilter className="w-3.5 h-3.5 text-[#0F5147]" aria-hidden="true" />
                <span>Search &amp; Filters</span>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5147] hover:underline cursor-pointer"
                >
                  <LuRotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>{t.transactions.resetFilters}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              {/* Search text */}
              <div className="sm:col-span-2">
                <label
                  htmlFor={searchInputId}
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Search description or notes
                </label>
                <div className="relative flex items-center">
                  <LuSearch
                    className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id={searchInputId}
                    name="q"
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="e.g. Uber, M-Pesa, Groceries..."
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-[#0F5147] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                  />
                </div>
              </div>

              {/* Account */}
              <div>
                <label
                  htmlFor={accountFilterId}
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Account
                </label>
                <select
                  id={accountFilterId}
                  name="accountId"
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 focus:border-[#0F5147] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                >
                  <option value="ALL">All {activeCurrency} accounts</option>
                  {currencyAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Category */}
              <div>
                <label
                  htmlFor={categoryFilterId}
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Category
                </label>
                <select
                  id={categoryFilterId}
                  name="categoryId"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 focus:border-[#0F5147] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                >
                  <option value="ALL">All categories</option>
                  <option value="UNCATEGORIZED">Uncategorized</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Type */}
              <div>
                <label
                  htmlFor={typeFilterId}
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Type
                </label>
                <select
                  id={typeFilterId}
                  name="type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as "ALL" | TransactionType)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 focus:border-[#0F5147] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                >
                  <option value="ALL">All types</option>
                  {TX_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date Range (stacked on mobile, compact pair) */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor={fromDateId}
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    From
                  </label>
                  <input
                    id={fromDateId}
                    name="from"
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/50 px-2 py-2 text-xs text-slate-900 focus:border-[#0F5147] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                  />
                </div>
                <div>
                  <label
                    htmlFor={toDateId}
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    To
                  </label>
                  <input
                    id={toDateId}
                    name="to"
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/50 px-2 py-2 text-xs text-slate-900 focus:border-[#0F5147] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                  />
                </div>
              </div>
            </div>
          </form>
        </search>

        {/* Responsive Accessible Transactions Table */}
        <div className="bg-white rounded-2xl border border-[#E5EBE8] shadow-xs overflow-hidden">
          {filteredRows.length === 0 ? (
            <div className="p-10 sm:p-14 text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-2xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center mb-3">
                <LuReceipt className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {hasActiveFilters
                  ? "No transactions match your filters"
                  : `No ${activeCurrency} transactions yet`}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md">
                {hasActiveFilters
                  ? "Try clearing your search term or widening the date range."
                  : `Log an income, expense, or transfer in ${activeCurrency} to start building your ledger.`}
              </p>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#E8F5F1] text-[#0F5147] hover:bg-[#D5EFE7] cursor-pointer"
                >
                  <LuRotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear filters</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAddOpen(true)}
                  className="mt-4 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold bg-[#0F5147] hover:bg-[#0C433A] text-white cursor-pointer"
                >
                  <LuPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Add Transaction</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby={tableCaptionId}
                className="tx-table-wrapper p-0 sm:p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0F5147]"
              >
                <table className="tx-ledger-table text-left">
                  <caption id={tableCaptionId} className="visually-hidden">
                    {activeCurrency} transactions ledger showing {filteredRows.length} entries
                  </caption>
                  <thead className="bg-[#F8FAF9] border-b border-[#E5EBE8]">
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th scope="col" className="px-4 py-3.5 border-b border-[#E5EBE8]">
                        Transaction
                      </th>
                      <th scope="col" className="px-4 py-3.5 border-b border-[#E5EBE8]">
                        Date
                      </th>
                      <th scope="col" className="px-4 py-3.5 border-b border-[#E5EBE8]">
                        Account
                      </th>
                      <th scope="col" className="px-4 py-3.5 border-b border-[#E5EBE8]">
                        Category
                      </th>
                      <th scope="col" className="px-4 py-3.5 border-b border-[#E5EBE8]">
                        Type
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3.5 border-b border-[#E5EBE8] text-right"
                      >
                        Amount
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3.5 border-b border-[#E5EBE8] text-right"
                      >
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredRows.map((tx) => {
                      const style = getTypeStyle(tx.type);
                      const formattedDate = new Intl.DateTimeFormat("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      }).format(new Date(tx.date));

                      return (
                        <tr key={tx.id} className="hover:bg-[#F8FAF9]/60 transition-colors">
                          {/* Row Header: Description + Notes */}
                          <th
                            scope="row"
                            className="px-4 py-3.5 font-semibold text-slate-900 align-middle max-w-[240px]"
                          >
                            <div className="truncate" title={tx.description}>
                              {tx.description}
                            </div>
                            {tx.notes && (
                              <div
                                className="text-[11px] font-normal text-slate-400 truncate mt-0.5"
                                title={tx.notes}
                              >
                                {tx.notes}
                              </div>
                            )}
                          </th>

                          {/* Date */}
                          <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap align-middle">
                            {formattedDate}
                          </td>

                          {/* Account */}
                          <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap align-middle">
                            {tx.type === "TRANSFER" && tx.transferAccountName
                              ? `${tx.accountName} → ${tx.transferAccountName}`
                              : tx.accountName}
                          </td>

                          {/* Inline Editable Category */}
                          <td className="px-4 py-3.5 align-middle">
                            <select
                              aria-label={`Category for ${tx.description}`}
                              value={tx.categoryId ?? ""}
                              disabled={updatingCatTxId === tx.id}
                              onChange={(e) =>
                                handleInlineCategoryChange(tx.id, e.target.value)
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147] disabled:opacity-50 max-w-[160px]"
                            >
                              <option value="">Uncategorized</option>
                              {categories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                          </td>

                          {/* Type Badge */}
                          <td className="px-4 py-3.5 whitespace-nowrap align-middle">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${style.badgeClass}`}
                            >
                              {style.label}
                            </span>
                          </td>

                          {/* Amount */}
                          <td
                            className={`px-4 py-3.5 text-right font-bold whitespace-nowrap align-middle ${style.amountClass}`}
                          >
                            {style.prefix}
                            {formatMoneyWithCurrency(tx.amount, tx.currency)}
                          </td>

                          {/* Actions */}
                          <td className="px-4 py-3.5 text-right whitespace-nowrap align-middle">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingTx(tx)}
                                aria-label={`Edit ${tx.description}`}
                                className="p-2 rounded-lg text-slate-400 hover:text-[#0F5147] hover:bg-[#E8F5F1] transition-colors cursor-pointer"
                              >
                                <LuPencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTx(tx)}
                                aria-label={`Delete ${tx.description}`}
                                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <LuTrash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {hasMoreOnServer && (
                <div className="px-4 py-3 bg-[#F8FAF9] border-t border-[#E5EBE8] text-[11px] text-slate-500 text-center">
                  Showing your 200 most recent transactions. Narrow your date range to inspect older records.
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Add Transaction Modal */}
      <AddTransactionModal
        isOpen={isAddOpen}
        onClose={() => {
          setIsAddOpen(false);
          router.refresh();
        }}
        accounts={accounts}
        defaultCurrency={activeCurrency}
      />

      {/* Edit Transaction Dialog */}
      <EditTransactionDialog
        tx={editingTx}
        categories={categories}
        onClose={() => setEditingTx(null)}
        onSaved={(desc) => {
          setEditingTx(null);
          setBanner({ type: "success", text: `Updated "${desc}".` });
          router.refresh();
        }}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteTransactionDialog
        tx={deletingTx}
        onClose={() => setDeletingTx(null)}
        onDeleted={(desc) => {
          setDeletingTx(null);
          setBanner({ type: "success", text: `Deleted "${desc}".` });
          router.refresh();
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Edit Transaction Native Modal Dialog                                       */
/* -------------------------------------------------------------------------- */

function EditTransactionDialog({
  tx,
  categories,
  onClose,
  onSaved,
}: {
  tx: LedgerTransactionRow | null;
  categories: Category[];
  onClose: () => void;
  onSaved: (description: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const descId = useId();
  const amountId = useId();
  const categoryId = useId();
  const dateId = useId();
  const notesId = useId();

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [selectedCat, setSelectedCat] = useState("");
  const [date, setDate] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useNativeDialog(dialogRef, Boolean(tx));

  useEffect(() => {
    if (tx) {
      setDescription(tx.description);
      setAmount(tx.amount);
      setSelectedCat(tx.categoryId ?? "");
      setDate(tx.date.slice(0, 10));
      setNotes(tx.notes ?? "");
      setError(null);
    }
  }, [tx]);

  function handleClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!tx) return;
    setError(null);

    const trimmedDesc = description.trim();
    const trimmedAmt = amount.trim();

    if (!trimmedDesc) {
      setError("Add a short description.");
      return;
    }
    if (!POSITIVE_AMOUNT_REGEX.test(trimmedAmt) || Number(trimmedAmt) <= 0) {
      setError("Enter a valid positive amount (up to 2 decimal places).");
      return;
    }

    startTransition(async () => {
      const res = await updateTransactionAction(tx.id, {
        description: trimmedDesc,
        amount: trimmedAmt,
        categoryId: selectedCat || null,
        date: date ? new Date(`${date}T12:00:00.000Z`).toISOString() : undefined,
        notes: notes.trim() || null,
      });

      if (res.error) {
        setError(res.error);
      } else {
        onSaved(trimmedDesc);
      }
    });
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={handleClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-[#E5EBE8] bg-white p-0 text-slate-800 shadow-2xl"
    >
      {tx && (
        <div className="p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
                EDIT TRANSACTION ({tx.currency})
              </div>
              <h1 id={headingId} className="text-xl font-bold text-slate-900 tracking-tight">
                Update Entry
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {tx.accountName} &bull; Currency and account are locked for balance integrity.
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close edit transaction modal"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <LuX className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor={descId} className="block text-xs font-semibold text-slate-700 mb-1.5">
                Description <span aria-hidden="true" className="text-rose-500">*</span>
              </label>
              <input
                id={descId}
                name="description"
                type="text"
                autoFocus
                required
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor={amountId}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Amount ({tx.currency}) <span aria-hidden="true" className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="absolute left-3.5 text-xs font-semibold text-slate-500"
                  >
                    {getCurrencySymbol(tx.currency).trim()}
                  </span>
                  <input
                    id={amountId}
                    name="amount"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    required
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-12 pr-3 py-2.5 text-base font-semibold text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={dateId}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Date
                </label>
                <input
                  id={dateId}
                  name="date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={categoryId}
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Category
              </label>
              <select
                id={categoryId}
                name="categoryId"
                value={selectedCat}
                onChange={(e) => setSelectedCat(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={notesId}
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Notes (optional)
              </label>
              <textarea
                id={notesId}
                name="notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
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
                {isPending ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Delete Transaction Confirmation Dialog (safe autofocus on Keep)            */
/* -------------------------------------------------------------------------- */

function DeleteTransactionDialog({
  tx,
  onClose,
  onDeleted,
}: {
  tx: LedgerTransactionRow | null;
  onClose: () => void;
  onDeleted: (description: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useNativeDialog(dialogRef, Boolean(tx));

  function handleClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    setError(null);
    onClose();
  }

  function handleDelete() {
    if (!tx) return;
    setError(null);
    startTransition(async () => {
      const res = await deleteTransactionAction(tx.id);
      if (res.error) {
        setError(res.error);
      } else {
        onDeleted(tx.description);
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
      {tx && (
        <div className="space-y-4">
          <div>
            <h1 id={headingId} className="text-lg font-bold text-slate-900">
              Delete &ldquo;{tx.description}&rdquo;?
            </h1>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              This removes{" "}
              <strong className="text-slate-700">
                {formatMoneyWithCurrency(tx.amount, tx.currency)}
              </strong>{" "}
              from your active balance sheet and budget envelope calculations.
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
              Keep Transaction
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleDelete}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {isPending ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
