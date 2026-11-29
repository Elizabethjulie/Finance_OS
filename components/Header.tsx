"use client";

import React, { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FinanceOSLogo, SearchIcon, PlusIcon } from "@/components/ui/icons";
import { LuGlobe, LuChevronDown, LuCheck, LuArrowLeftRight } from "react-icons/lu";
import { logoutAction, updateBaseCurrencyAction } from "@/app/dashboard/actions";
import { AddTransactionModal } from "@/components/AddTransactionModal";
import { CurrencyConverterModal } from "@/components/CurrencyConverterModal";
import { GlobalSearchModal } from "@/components/GlobalSearchModal";
import { NotificationsDropdown } from "@/components/NotificationsDropdown";
import type { Account, Currency } from "@/lib/generated/prisma/client";

interface HeaderProps {
  userName?: string;
  planName?: string;
  accounts?: Account[];
  defaultCurrency?: string;
}

export function Header({
  userName = "Account",
  planName,
  accounts = [],
  defaultCurrency = "KES",
}: HeaderProps) {
  const pathname = usePathname();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isConverterOpen, setIsConverterOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isCurrencyMenuOpen, setIsCurrencyMenuOpen] = useState(false);
  const [isLoggingOut, startLogout] = useTransition();
  const [isUpdatingCurrency, startUpdateCurrency] = useTransition();

  const workspaceSubtitle = planName || `${defaultCurrency} Workspace`;

  // Global Cmd+K / Ctrl+K shortcut to open workspace search
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function handleSelectCurrency(currency: "KES" | "EUR" | "USD" | "GBP") {
    setIsCurrencyMenuOpen(false);
    startUpdateCurrency(async () => {
      await updateBaseCurrencyAction(currency);
    });
  }

  const isOverview = pathname === "/dashboard";
  const isAccounts = pathname.startsWith("/dashboard/accounts") || pathname === "/accounts";
  const isTransactions =
    pathname.startsWith("/dashboard/transactions") || pathname === "/transactions";
  const isBudgets = pathname.startsWith("/dashboard/budgets");
  const isGoals = pathname.startsWith("/dashboard/goals") || pathname === "/goals";
  const isInsights = pathname.startsWith("/dashboard/insights");

  const initials =
    userName
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-[#E5EBE8] px-4 sm:px-8 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Logo & Navigation */}
          <div className="flex items-center gap-8">
            <Link href="/dashboard" className="transition-opacity hover:opacity-90">
              <FinanceOSLogo />
            </Link>

            <nav aria-label="Main navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
              <Link
                href="/dashboard"
                className={`transition-colors py-1 ${
                  isOverview
                    ? "text-[#0F5147] font-semibold border-b-2 border-[#0F5147]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                Overview
              </Link>
              <Link
                href="/dashboard/accounts"
                className={`transition-colors py-1 ${
                  isAccounts
                    ? "text-[#0F5147] font-semibold border-b-2 border-[#0F5147]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                Accounts
              </Link>
              <Link
                href="/dashboard/transactions"
                className={`transition-colors py-1 ${
                  isTransactions
                    ? "text-[#0F5147] font-semibold border-b-2 border-[#0F5147]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                Transactions
              </Link>
              <Link
                href="/dashboard/budgets"
                className={`transition-colors py-1 ${
                  isBudgets
                    ? "text-[#0F5147] font-semibold border-b-2 border-[#0F5147]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                Budgets
              </Link>
              <Link
                href="/dashboard/goals"
                className={`transition-colors py-1 ${
                  isGoals
                    ? "text-[#0F5147] font-semibold border-b-2 border-[#0F5147]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                Goals
              </Link>
              <Link
                href="/dashboard/insights"
                className={`transition-colors py-1 ${
                  isInsights
                    ? "text-[#0F5147] font-semibold border-b-2 border-[#0F5147]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                Insights
              </Link>
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2.5">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-slate-500 hover:text-slate-900 rounded-full hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
              aria-label="Search workspace (Ctrl+K)"
              title="Search transactions, accounts & goals (Ctrl+K)"
            >
              <SearchIcon className="w-4 h-4" />
              <kbd className="hidden lg:inline-block text-[10px] font-semibold text-slate-400 bg-slate-100 border border-slate-200/80 rounded px-1.5 py-0.5">
                Ctrl K
              </kbd>
            </button>

            {/* Real Live Notifications Dropdown */}
            <NotificationsDropdown />

            {/* Live FX Converter Button */}
            <button
              type="button"
              onClick={() => setIsConverterOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#F0F9F6] hover:bg-[#E8F5F1] text-[#0F5147] transition-colors cursor-pointer border border-[#D1EFE6]"
              title="Open Live Currency Converter"
              aria-label="Open live currency converter"
            >
              <LuArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">FX</span>
            </button>

            {/* Currency Selector Pill */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsCurrencyMenuOpen(!isCurrencyMenuOpen)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer border border-slate-200/60"
                title="Change Base Currency"
              >
                <LuGlobe className="w-3.5 h-3.5 text-slate-500" />
                <span>{defaultCurrency}</span>
                <LuChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {isCurrencyMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-lg border border-slate-100 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-3 py-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-50">
                    Base Workspace Currency
                  </div>
                  {(["KES", "EUR", "USD", "GBP"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      disabled={isUpdatingCurrency}
                      onClick={() => handleSelectCurrency(c)}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
                        defaultCurrency === c
                          ? "font-bold text-[#0F5147] bg-[#E8F5F1]"
                          : "text-slate-700"
                      }`}
                    >
                      <span>
                        {c === "KES"
                          ? "KES — Kenyan Shilling (KSh)"
                          : c === "EUR"
                          ? "EUR — Euro (€)"
                          : c === "GBP"
                          ? "GBP — British Pound (£)"
                          : "USD — US Dollar ($)"}
                      </span>
                      {defaultCurrency === c && (
                        <LuCheck className="w-3.5 h-3.5 text-[#0F5147] shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Add Transaction Pill Button */}
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 bg-[#0F5147] hover:bg-[#0C433A] text-white px-4 py-2 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Transaction</span>
            </button>

            {/* User Avatar & Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                className="flex items-center gap-2.5 p-1 rounded-full hover:bg-slate-50 transition-colors focus:outline-none cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#0F5147] to-[#1E3A8A] text-white flex items-center justify-center font-semibold text-xs shadow-xs overflow-hidden">
                  {initials}
                </div>
                <div className="hidden lg:block text-left text-xs">
                  <div className="font-semibold text-slate-900">{userName}</div>
                  <div className="text-[10px] text-slate-400">{workspaceSubtitle}</div>
                </div>
              </button>

              {isUserMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-slate-100 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-3 py-2 border-b border-slate-100 lg:hidden">
                    <p className="text-xs font-semibold text-slate-900">{userName}</p>
                    <p className="text-[10px] text-slate-400">{workspaceSubtitle}</p>
                  </div>
                  <Link
                    href="/dashboard"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Overview
                  </Link>
                  <Link
                    href="/dashboard/accounts"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Accounts &amp; Wallets
                  </Link>
                  <Link
                    href="/dashboard/transactions"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Transactions Ledger
                  </Link>
                  <Link
                    href="/dashboard/budgets"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Budget Planner
                  </Link>
                  <Link
                    href="/dashboard/goals"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Goals &amp; Milestones
                  </Link>
                  <Link
                    href="/dashboard/insights"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Monthly Insights
                  </Link>
                  <div className="h-px bg-slate-100 my-1" />
                  <button
                    type="button"
                    disabled={isLoggingOut}
                    onClick={() => startLogout(() => logoutAction())}
                    className="w-full text-left px-3.5 py-1.5 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                  >
                    {isLoggingOut ? "Logging out..." : "Log out"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Global Search Modal */}
      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onOpenFxConverter={() => setIsConverterOpen(true)}
      />

      {/* Transaction Modal */}
      <AddTransactionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        accounts={accounts}
        defaultCurrency={defaultCurrency}
      />

      {/* Live FX Currency Converter Modal */}
      <CurrencyConverterModal
        isOpen={isConverterOpen}
        onClose={() => setIsConverterOpen(false)}
        initialFrom={(defaultCurrency === "KES" ? "USD" : defaultCurrency) as Currency}
        initialTo={(defaultCurrency === "KES" ? "KES" : "USD") as Currency}
      />
    </>
  );
}
