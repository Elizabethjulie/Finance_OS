"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { AddAccountModal } from "@/components/AddAccountModal";
import { EditAccountModal, type EditableAccountData } from "@/components/EditAccountModal";
import { syncBalancesAction } from "@/app/dashboard/actions";
import {
  BankIcon,
  MobileTowerIcon,
  WalletIcon,
  LeafInvestIcon,
  CashJarIcon,
  PiggyBankIcon,
  ShieldIcon,
  RefreshIcon,
  PlusIcon,
  LightbulbIcon,
} from "@/components/ui/icons";
import { LuX, LuPencil } from "react-icons/lu";
import Decimal from "decimal.js";
import type { Account, AccountType, Currency } from "@/lib/generated/prisma/client";
import { formatAmount, toDecimal, getCurrencySymbol } from "@/lib/finance/money";
import type { AccountWithBalance } from "@/services/account/balances";
import { useLanguage } from "@/lib/i18n/LanguageContext";

interface AccountsClientProps {
  user: {
    name: string;
    baseCurrency: string;
  };
  accounts: Account[];
  accountBalances?: AccountWithBalance[];
}

function formatMoneyDisplay(value: Decimal | string): string {
  const [intPart, decPart = "00"] = formatAmount(toDecimal(value)).split(".");
  const sign = intPart.startsWith("-") ? "-" : "";
  const digits = sign ? intPart.slice(1) : intPart;
  const withCommas = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${withCommas}.${decPart}`;
}

function renderCurrencyBreakdown(
  items: Array<{ currency: string; balanceDecimal: Decimal }>,
  fallbackCurrency: string
): string {
  const byCurr = new Map<string, Decimal>();
  for (const it of items) {
    const prev = byCurr.get(it.currency) ?? new Decimal(0);
    byCurr.set(it.currency, prev.plus(it.balanceDecimal));
  }
  if (byCurr.size === 0) {
    return `${getCurrencySymbol(fallbackCurrency)}0.00`;
  }
  return Array.from(byCurr.entries())
    .map(([curr, total]) => `${getCurrencySymbol(curr)}${formatMoneyDisplay(total)}`)
    .join(" + ");
}

export function AccountsClient({
  user,
  accounts,
  accountBalances = [],
}: AccountsClientProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [selectedGroupType, setSelectedGroupType] = useState<AccountType>("BANK");
  const [editingAccount, setEditingAccount] = useState<EditableAccountData | null>(null);
  const [isSyncing, startSync] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);

  const sourceAccounts: AccountWithBalance[] =
    accountBalances.length > 0
      ? accountBalances
      : accounts.map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          currency: a.currency,
          balance: formatAmount(toDecimal(String(a.openingBalance ?? "0"))),
        }));

  function openEditFor(acct: {
    id: string;
    name: string;
    type: AccountType;
    currency: Currency;
    rawBalance: string;
  }) {
    setEditingAccount({
      id: acct.id,
      name: acct.name,
      type: acct.type,
      currency: acct.currency,
      currentBalance: acct.rawBalance,
    });
  }

  const allBankData = sourceAccounts
    .filter((a) => a.type === "BANK" || a.type === "SAVINGS")
    .map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      currency: a.currency,
      badge: a.type === "SAVINGS" ? t.accounts.badgeSavings : t.accounts.badgeBank,
      subtext: `•••• ${a.id.slice(-4)} • ${a.currency}`,
      status: t.accounts.activeAccount,
      balanceLabel: t.accounts.availableBalance,
      rawBalance: a.balance,
      balanceDecimal: toDecimal(a.balance),
      balance: formatMoneyDisplay(a.balance),
      iconType: a.type === "SAVINGS" ? "piggy" : "bank",
    }));

  const allMobileData = sourceAccounts
    .filter((a) => a.type === "MOBILE_MONEY")
    .map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      currency: a.currency,
      subtext: `Mobile Wallet • ${a.currency}`,
      status: t.accounts.activeWallet,
      balanceLabel: t.accounts.walletBalance,
      rawBalance: a.balance,
      balanceDecimal: toDecimal(a.balance),
      balance: formatMoneyDisplay(a.balance),
      iconType: "mobile",
    }));

  const allMmfData = sourceAccounts
    .filter((a) => a.type === "MMF" || a.type === "INVESTMENT")
    .map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      currency: a.currency,
      badge: a.type === "MMF" ? t.accounts.badgeMmf : t.accounts.badgeInvestment,
      subtext: `${a.type === "MMF" ? t.accounts.badgeMmf : t.accounts.badgeInvestment} • ${a.currency}`,
      status: t.accounts.activeFund,
      balanceLabel: t.accounts.portfolioValue,
      rawBalance: a.balance,
      balanceDecimal: toDecimal(a.balance),
      balance: formatMoneyDisplay(a.balance),
    }));

  const allCashData = sourceAccounts
    .filter((a) => a.type === "CASH")
    .map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      currency: a.currency,
      subtext: `${t.accounts.cashSectionTitle} • ${a.currency}`,
      status: t.accounts.activeCash,
      balanceLabel: t.accounts.countedCash,
      rawBalance: a.balance,
      balanceDecimal: toDecimal(a.balance),
      balance: formatMoneyDisplay(a.balance),
    }));

  const allOtherData = sourceAccounts
    .filter((a) => a.type === "OTHER")
    .map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      currency: a.currency,
      subtext: `${t.accounts.otherSectionTitle} • ${a.currency}`,
      status: t.accounts.activeAccount,
      balanceLabel: t.accounts.currentBalance,
      rawBalance: a.balance,
      balanceDecimal: toDecimal(a.balance),
      balance: formatMoneyDisplay(a.balance),
    }));

  function handleOpenAddGroup(type: AccountType) {
    setSelectedGroupType(type);
    setIsAddAccountOpen(true);
  }

  function handleSync() {
    startSync(async () => {
      await syncBalancesAction();
      setNotice(t.accounts.refreshedNotice);
      router.refresh();
      setTimeout(() => setNotice(null), 3500);
    });
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-800 flex flex-col">
      <Header
        userName={user.name || "User"}
        accounts={accounts}
        defaultCurrency={user.baseCurrency}
      />

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-8 py-8 flex-1 flex flex-col gap-8">
        {/* Top Header Section */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#E8F5F1] text-[#0F5147] mb-2">
              <ShieldIcon className="w-3.5 h-3.5" />
              <span>{t.accounts.eyebrow}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {t.accounts.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {t.accounts.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Net Available badge */}
            <div className="inline-flex items-center gap-2 bg-white border border-[#E5EBE8] px-3.5 py-1.5 rounded-full text-xs font-semibold text-slate-800 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{t.accounts.netAvailable}</span>
              <span className="text-slate-900">
                {renderCurrencyBreakdown(
                  sourceAccounts.map((a) => ({
                    currency: a.currency,
                    balanceDecimal: toDecimal(a.balance),
                  })),
                  user.baseCurrency
                )}
              </span>
              <span className="text-slate-400 font-normal">
                {t.accounts.across} {sourceAccounts.length}{" "}
                {sourceAccounts.length === 1
                  ? t.accounts.accountSingle
                  : t.accounts.accountPlural}
              </span>
            </div>

            {/* Refresh Balances */}
            <button
              type="button"
              disabled={isSyncing}
              onClick={handleSync}
              className="inline-flex items-center gap-1.5 bg-[#E8F5F1] hover:bg-[#D5EFE7] text-[#0F5147] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
            >
              <RefreshIcon className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
              <span>{isSyncing ? t.accounts.refreshing : t.accounts.refreshBalances}</span>
            </button>

            {/* Add new account */}
            <button
              type="button"
              onClick={() => handleOpenAddGroup("BANK")}
              className="inline-flex items-center gap-1.5 bg-[#0F5147] hover:bg-[#0C433A] text-white px-4 py-1.5 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>{t.accounts.addNewAccount}</span>
            </button>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-center justify-between"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-emerald-600 hover:text-emerald-900 p-0.5 rounded transition-colors cursor-pointer"
              aria-label="Dismiss notice"
            >
              <LuX className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Section 1: Bank Accounts */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center">
                <BankIcon className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  {t.accounts.bankSectionTitle}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {allBankData.length}{" "}
                  {allBankData.length === 1
                    ? t.accounts.connectedSingle
                    : t.accounts.connectedPlural}
                </p>
              </div>
            </div>
            <div className="text-xs sm:text-sm font-semibold text-slate-800">
              Total:{" "}
              <span className="font-bold">
                {renderCurrencyBreakdown(allBankData, user.baseCurrency)}
              </span>
            </div>
          </div>

          {allBankData.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E5EBE8] p-6 text-center text-xs text-slate-400">
              No bank or savings accounts added yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allBankData.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-shadow"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                        {item.iconType === "bank" ? (
                          <BankIcon className="w-5 h-5" />
                        ) : (
                          <PiggyBankIcon className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                          {item.badge && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E8F5F1] text-[#0F5147]">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">{item.subtext}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditFor(item)}
                      aria-label={`Edit ${item.name} balance and details`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-[#0F5147] bg-slate-50 hover:bg-[#E8F5F1] border border-slate-200/70 transition-colors cursor-pointer shrink-0"
                    >
                      <LuPencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.common.edit}</span>
                    </button>
                  </div>

                  <div className="mt-6 flex items-end justify-between border-t border-slate-50 pt-3">
                    <span className="text-xs text-slate-500">{item.status}</span>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                        {item.balanceLabel}
                      </div>
                      <div className="text-xl font-bold text-slate-900 tracking-tight">
                        {getCurrencySymbol(item.currency)}
                        {item.balance}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => handleOpenAddGroup("BANK")}
            className="w-full py-2.5 rounded-2xl border border-dashed border-[#A5D8CD] bg-[#F4F9F7] hover:bg-[#EBF7F4] text-[#0F5147] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>Add bank or savings account</span>
          </button>
        </section>

        {/* Section 2: Mobile Money & Digital Wallets */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center">
                <MobileTowerIcon className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  {t.accounts.mobileSectionTitle}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {allMobileData.length} {allMobileData.length === 1 ? "wallet" : "wallets"} active
                </p>
              </div>
            </div>
            <div className="text-xs sm:text-sm font-semibold text-slate-800">
              Total:{" "}
              <span className="font-bold">
                {renderCurrencyBreakdown(allMobileData, user.baseCurrency)}
              </span>
            </div>
          </div>

          {allMobileData.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E5EBE8] p-6 text-center text-xs text-slate-400">
              No mobile money or digital wallets added yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allMobileData.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-shadow"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#0F5147] flex items-center justify-center shrink-0">
                        {item.iconType === "mobile" ? (
                          <MobileTowerIcon className="w-5 h-5" />
                        ) : (
                          <WalletIcon className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                        <p className="text-xs text-slate-400 mt-0.5">{item.subtext}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditFor(item)}
                      aria-label={`Edit ${item.name} balance and details`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-[#0F5147] bg-slate-50 hover:bg-[#E8F5F1] border border-slate-200/70 transition-colors cursor-pointer shrink-0"
                    >
                      <LuPencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.common.edit}</span>
                    </button>
                  </div>

                  <div className="mt-6 flex items-end justify-between border-t border-slate-50 pt-3">
                    <span className="text-xs text-slate-500">{item.status}</span>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                        {item.balanceLabel}
                      </div>
                      <div className="text-xl font-bold text-slate-900 tracking-tight">
                        {getCurrencySymbol(item.currency)}
                        {item.balance}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => handleOpenAddGroup("MOBILE_MONEY")}
            className="w-full py-2.5 rounded-2xl border border-dashed border-[#A5D8CD] bg-[#F4F9F7] hover:bg-[#EBF7F4] text-[#0F5147] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>Add mobile wallet</span>
          </button>
        </section>

        {/* Section 3: Split Row (MMF & Savings Apps + Cash) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* MMF, Savings Apps & Investments */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center shrink-0">
                  <LeafInvestIcon className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    {t.accounts.mmfSectionTitle}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {allMmfData.length} {allMmfData.length === 1 ? "fund / app" : "funds & apps"}{" "}
                    tracked (e.g. Sanlam, Etica, Ziidi, CIC, Mansa-X)
                  </p>
                </div>
              </div>
              <div className="text-xs sm:text-sm font-bold text-slate-800 shrink-0">
                {renderCurrencyBreakdown(allMmfData, user.baseCurrency)}
              </div>
            </div>

            {allMmfData.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E5EBE8] p-6 text-center text-xs text-slate-400">
                No MMF, savings app, or investment accounts added yet.
              </div>
            ) : (
              allMmfData.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-shadow"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <LeafInvestIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                          {item.badge && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E8F5F1] text-[#0F5147]">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">{item.subtext}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditFor(item)}
                      aria-label={`Edit ${item.name} balance and details`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-[#0F5147] bg-slate-50 hover:bg-[#E8F5F1] border border-slate-200/70 transition-colors cursor-pointer shrink-0"
                    >
                      <LuPencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.common.edit}</span>
                    </button>
                  </div>

                  <div className="mt-6 flex items-end justify-between border-t border-slate-50 pt-3">
                    <span className="text-xs text-slate-500">{item.status}</span>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                        {item.balanceLabel}
                      </div>
                      <div className="text-xl font-bold text-slate-900 tracking-tight">
                        {getCurrencySymbol(item.currency)}
                        {item.balance}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}

            <button
              type="button"
              onClick={() => handleOpenAddGroup("MMF")}
              className="w-full py-2.5 rounded-2xl border border-dashed border-[#A5D8CD] bg-[#F4F9F7] hover:bg-[#EBF7F4] text-[#0F5147] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>Add MMF or Savings App</span>
            </button>
          </section>

          {/* Physical Cash */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <CashJarIcon className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    {t.accounts.cashSectionTitle}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {allCashData.length} tangible {allCashData.length === 1 ? "purse" : "purses"}
                  </p>
                </div>
              </div>
              <div className="text-xs sm:text-sm font-bold text-slate-800">
                {renderCurrencyBreakdown(allCashData, user.baseCurrency)}
              </div>
            </div>

            {allCashData.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E5EBE8] p-6 text-center text-xs text-slate-400">
                No physical cash accounts added yet.
              </div>
            ) : (
              allCashData.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-shadow"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                        <CashJarIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                        <p className="text-xs text-slate-400 mt-0.5">{item.subtext}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditFor(item)}
                      aria-label={`Edit ${item.name} balance and details`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-[#0F5147] bg-slate-50 hover:bg-[#E8F5F1] border border-slate-200/70 transition-colors cursor-pointer shrink-0"
                    >
                      <LuPencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.common.edit}</span>
                    </button>
                  </div>

                  <div className="mt-6 flex items-end justify-between border-t border-slate-50 pt-3">
                    <span className="text-xs text-slate-500">{item.status}</span>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                        {item.balanceLabel}
                      </div>
                      <div className="text-xl font-bold text-slate-900 tracking-tight">
                        {getCurrencySymbol(item.currency)}
                        {item.balance}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}

            <button
              type="button"
              onClick={() => handleOpenAddGroup("CASH")}
              className="w-full py-2.5 rounded-2xl border border-dashed border-[#A5D8CD] bg-[#F4F9F7] hover:bg-[#EBF7F4] text-[#0F5147] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>Add physical cash wallet</span>
            </button>
          </section>
        </div>

        {/* Optional Section 4: Other Accounts */}
        {allOtherData.length > 0 && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <WalletIcon className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    {t.accounts.otherSectionTitle}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {allOtherData.length} {allOtherData.length === 1 ? "account" : "accounts"}
                  </p>
                </div>
              </div>
              <div className="text-xs sm:text-sm font-bold text-slate-800">
                {renderCurrencyBreakdown(allOtherData, user.baseCurrency)}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allOtherData.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-[#E5EBE8] p-5 shadow-xs flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                        <WalletIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                        <p className="text-xs text-slate-400 mt-0.5">{item.subtext}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditFor(item)}
                      aria-label={`Edit ${item.name} balance and details`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-[#0F5147] bg-slate-50 hover:bg-[#E8F5F1] border border-slate-200/70 transition-colors cursor-pointer shrink-0"
                    >
                      <LuPencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.common.edit}</span>
                    </button>
                  </div>
                  <div className="mt-6 flex items-end justify-between border-t border-slate-50 pt-3">
                    <span className="text-xs text-slate-500">{item.status}</span>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                        {item.balanceLabel}
                      </div>
                      <div className="text-xl font-bold text-slate-900 tracking-tight">
                        {getCurrencySymbol(item.currency)}
                        {item.balance}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Bottom Status Card */}
        <div className="rounded-2xl bg-white border border-[#E5EBE8] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center shrink-0">
              <LightbulbIcon className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                Everything is up-to-date!
              </h4>
              <p className="text-xs text-slate-500">
                All account balances are calculated deterministically from your opening balances and recorded transactions.
              </p>
            </div>
          </div>

          <Link
            href="/dashboard/transactions"
            className="self-end sm:self-auto bg-[#E8F5F1] hover:bg-[#D5EFE7] text-[#0F5147] px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap"
          >
            View Transactions Ledger &rarr;
          </Link>
        </div>
      </main>

      {/* Add Account Modal */}
      <AddAccountModal
        isOpen={isAddAccountOpen}
        onClose={() => {
          setIsAddAccountOpen(false);
          router.refresh();
        }}
        defaultType={selectedGroupType}
        defaultCurrency={user.baseCurrency}
      />

      {/* Edit Account & Balance Reconciliation Modal */}
      <EditAccountModal
        account={editingAccount}
        onClose={() => setEditingAccount(null)}
        onUpdated={(msg) => {
          setEditingAccount(null);
          setNotice(msg);
          router.refresh();
          setTimeout(() => setNotice(null), 4000);
        }}
      />
    </div>
  );
}
