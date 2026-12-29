"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FinanceOSLogo, SearchIcon, PlusIcon } from "@/components/ui/icons";
import { LuGlobe, LuChevronDown, LuCheck, LuMenu, LuX } from "react-icons/lu";
import { logoutAction, updateBaseCurrencyAction } from "@/app/dashboard/actions";
import { AddTransactionModal } from "@/components/AddTransactionModal";
import { CurrencyConverterModal } from "@/components/CurrencyConverterModal";
import { GlobalSearchModal } from "@/components/GlobalSearchModal";
import { NotificationsDropdown } from "@/components/NotificationsDropdown";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { Account, Currency } from "@/lib/generated/prisma/client";

interface HeaderProps {
  userName?: string;
  planName?: string;
  accounts?: Account[];
  defaultCurrency?: string;
}

const CURRENCY_OPTIONS = [
  { code: "KES" as const, label: "KES — Kenyan Shilling (KSh)" },
  { code: "EUR" as const, label: "EUR — Euro (€)" },
  { code: "USD" as const, label: "USD — US Dollar ($)" },
  { code: "GBP" as const, label: "GBP — British Pound (£)" },
];

export function Header({
  userName = "Account",
  accounts = [],
  defaultCurrency = "KES",
}: HeaderProps) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const currencyMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isConverterOpen, setIsConverterOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isCurrencyMenuOpen, setIsCurrencyMenuOpen] = useState(false);
  const [isLoggingOut, startLogout] = useTransition();
  const [isUpdatingCurrency, startUpdateCurrency] = useTransition();

  // Close mobile menu when route changes
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsUserMenuOpen(false);
    setIsCurrencyMenuOpen(false);
  }, [pathname]);

  // Global Cmd+K / Ctrl+K shortcut to open workspace search + Escape closes menus
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen(true);
      } else if (e.key === "Escape") {
        setIsMobileMenuOpen(false);
        setIsUserMenuOpen(false);
        setIsCurrencyMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close desktop dropdowns on outside pointer click
  useEffect(() => {
    if (!isCurrencyMenuOpen && !isUserMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (isCurrencyMenuOpen && currencyMenuRef.current && !currencyMenuRef.current.contains(target)) {
        setIsCurrencyMenuOpen(false);
      }
      if (isUserMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setIsUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [isCurrencyMenuOpen, isUserMenuOpen]);

  function handleSelectCurrency(currency: "KES" | "EUR" | "USD" | "GBP") {
    setIsCurrencyMenuOpen(false);
    startUpdateCurrency(async () => {
      await updateBaseCurrencyAction(currency);
    });
  }

  function handleLogout() {
    try {
      window.localStorage.removeItem("finance-os:read-notification-ids");
    } catch {
      // Ignore storage errors
    }
    startLogout(() => logoutAction());
  }

  const isOverview = pathname === "/dashboard";
  const isAccounts = pathname.startsWith("/dashboard/accounts") || pathname === "/accounts";
  const isTransactions =
    pathname.startsWith("/dashboard/transactions") || pathname === "/transactions";
  const isBudgets = pathname.startsWith("/dashboard/budgets");
  const isGoals = pathname.startsWith("/dashboard/goals") || pathname === "/goals";
  const isInsights = pathname.startsWith("/dashboard/insights");
  const isSettings = pathname.startsWith("/dashboard/settings");

  const navItems = [
    { href: "/dashboard", label: t.nav.overview, active: isOverview },
    { href: "/dashboard/accounts", label: t.nav.accounts, active: isAccounts },
    { href: "/dashboard/transactions", label: t.nav.transactions, active: isTransactions },
    { href: "/dashboard/budgets", label: t.nav.budgets, active: isBudgets },
    { href: "/dashboard/goals", label: t.nav.goals, active: isGoals },
    { href: "/dashboard/insights", label: t.nav.insights, active: isInsights },
  ];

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
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-[#E5EBE8] px-3 sm:px-6 xl:px-8 py-2.5 sm:py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3 min-w-0">
          {/* Left: Mobile Menu Trigger + Logo + Desktop Navigation */}
          <div className="flex items-center gap-2 sm:gap-4 lg:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen((prev) => !prev);
                setIsUserMenuOpen(false);
                setIsCurrencyMenuOpen(false);
              }}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-main-nav"
              aria-label={isMobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
            >
              {isMobileMenuOpen ? (
                <LuX className="w-5 h-5" aria-hidden="true" />
              ) : (
                <LuMenu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            <Link href="/dashboard" className="transition-opacity hover:opacity-90 shrink-0">
              <FinanceOSLogo
                className="w-7 h-7 sm:w-8 sm:h-8"
                textClassName="text-base sm:text-xl font-bold tracking-tight"
              />
            </Link>

            <nav
              aria-label={t.nav.mainNavigation}
              className="hidden lg:flex items-center gap-4 xl:gap-6 text-[13px] xl:text-sm font-medium"
            >
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`transition-colors py-1 whitespace-nowrap ${
                    item.active
                      ? "text-[#0F5147] font-semibold border-b-2 border-[#0F5147]"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 min-w-[36px] min-h-[36px] px-2 py-1.5 text-slate-500 hover:text-slate-900 rounded-full hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
              aria-label={t.nav.searchTooltip}
              title={t.nav.searchTooltip}
            >
              <SearchIcon className="w-4 h-4" />
              <kbd className="hidden xl:inline-block text-[10px] font-semibold text-slate-400 bg-slate-100 border border-slate-200/80 rounded px-1.5 py-0.5">
                Ctrl K
              </kbd>
            </button>

            {/* EN | FR Language Switcher (shown inline from sm+, inside drawer on phones) */}
            <div className="hidden sm:flex">
              <LanguageToggle size="compact" />
            </div>

            {/* Real Live Notifications Dropdown */}
            <NotificationsDropdown />

            {/* Currency Selector Pill (shown inline from sm+, inside drawer on phones) */}
            <div ref={currencyMenuRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  setIsCurrencyMenuOpen((prev) => !prev);
                  setIsUserMenuOpen(false);
                }}
                aria-expanded={isCurrencyMenuOpen}
                className="inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer border border-slate-200/60"
                title={t.nav.changeBaseCurrency}
              >
                <LuGlobe className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>{defaultCurrency}</span>
                <LuChevronDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
              </button>

              {isCurrencyMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-100 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-3 py-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-50">
                    {t.nav.baseWorkspaceCurrency}
                  </div>
                  {CURRENCY_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      disabled={isUpdatingCurrency}
                      onClick={() => handleSelectCurrency(opt.code)}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
                        defaultCurrency === opt.code
                          ? "font-bold text-[#0F5147] bg-[#E8F5F1]"
                          : "text-slate-700"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {defaultCurrency === opt.code && (
                        <LuCheck className="w-3.5 h-3.5 text-[#0F5147] shrink-0" aria-hidden="true" />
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
              aria-label={t.nav.addTransaction}
              className="inline-flex items-center justify-center gap-1.5 min-w-[36px] min-h-[36px] bg-[#0F5147] hover:bg-[#0C433A] text-white px-2.5 md:px-3.5 py-2 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span className="hidden md:inline lg:hidden xl:inline whitespace-nowrap">
                {t.nav.addTransaction}
              </span>
            </button>

            {/* User Avatar & Dropdown (Name Only) */}
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsUserMenuOpen((prev) => !prev);
                  setIsCurrencyMenuOpen(false);
                }}
                aria-expanded={isUserMenuOpen}
                aria-label={`${userName}`}
                className="flex items-center gap-2 p-1 rounded-full hover:bg-slate-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147] cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#0F5147] to-[#1E3A8A] text-white flex items-center justify-center font-semibold text-xs shadow-xs overflow-hidden shrink-0">
                  {initials}
                </div>
                <span className="hidden xl:inline text-xs font-semibold text-slate-900 max-w-[140px] truncate">
                  {userName}
                </span>
                <LuChevronDown className="hidden xl:inline w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              </button>

              {isUserMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-lg border border-slate-100 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-3.5 py-2 border-b border-slate-100 xl:hidden">
                    <p className="text-xs font-semibold text-slate-900 truncate">{userName}</p>
                  </div>
                  <Link
                    href="/dashboard/settings"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-2 text-xs font-semibold text-[#0F5147] hover:bg-[#F0F9F6]"
                  >
                    {t.nav.profileAndSettings}
                  </Link>
                  <div className="h-px bg-slate-100 my-1" />
                  <Link
                    href="/dashboard"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    {t.nav.overview}
                  </Link>
                  <Link
                    href="/dashboard/accounts"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    {t.nav.accountsAndWallets}
                  </Link>
                  <Link
                    href="/dashboard/transactions"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    {t.nav.transactionsLedger}
                  </Link>
                  <Link
                    href="/dashboard/budgets"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    {t.nav.budgetPlanner}
                  </Link>
                  <Link
                    href="/dashboard/goals"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    {t.nav.goalsAndMilestones}
                  </Link>
                  <Link
                    href="/dashboard/insights"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="block px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    {t.nav.monthlyInsights}
                  </Link>
                  <div className="h-px bg-slate-100 my-1" />
                  <button
                    type="button"
                    disabled={isLoggingOut}
                    onClick={handleLogout}
                    className="w-full text-left px-3.5 py-1.5 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                  >
                    {isLoggingOut ? t.nav.loggingOut : t.nav.logOut}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile / Tablet Collapsible Navigation Drawer (< lg) */}
        {isMobileMenuOpen && (
          <div
            id="mobile-main-nav"
            className="lg:hidden mt-3 pt-3 border-t border-[#E5EBE8] space-y-3 animate-in fade-in duration-150"
          >
            <nav aria-label={t.nav.mainNavigation} className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center transition-colors ${
                    item.active
                      ? "bg-[#E8F5F1] text-[#0F5147]"
                      : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/dashboard/settings"
                onClick={() => setIsMobileMenuOpen(false)}
                className={`col-span-2 sm:col-span-3 min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center transition-colors ${
                  isSettings
                    ? "bg-[#E8F5F1] text-[#0F5147]"
                    : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {t.nav.profileAndSettings}
              </Link>
            </nav>

            {/* Language & Base Currency Controls on Mobile */}
            <div className="sm:hidden pt-3 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-600">
                  {t.common.languageLabel}
                </span>
                <LanguageToggle size="default" />
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t.nav.baseWorkspaceCurrency}
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {CURRENCY_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      disabled={isUpdatingCurrency}
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        handleSelectCurrency(opt.code);
                      }}
                      className={`min-h-[40px] rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        defaultCurrency === opt.code
                          ? "bg-[#0F5147] text-white border-[#0F5147]"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {opt.code}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 truncate">{userName}</span>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
              >
                {isLoggingOut ? t.nav.loggingOut : t.nav.logOut}
              </button>
            </div>
          </div>
        )}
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
