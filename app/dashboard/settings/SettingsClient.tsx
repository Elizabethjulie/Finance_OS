"use client";

import React, { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LuUser,
  LuShield,
  LuSettings,
  LuEye,
  LuEyeOff,
  LuCheck,
  LuCircleAlert,
  LuCircleCheck,
  LuWallet,
  LuTarget,
  LuReceipt,
  LuTrendingUp,
  LuMail,
  LuKeyRound,
} from "react-icons/lu";
import { Header } from "@/components/Header";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { Locale } from "@/lib/i18n/types";
import type { Account, Currency } from "@/lib/generated/prisma/client";
import { changePasswordAction, updateProfileAction } from "./actions";

const CURRENCIES: ReadonlyArray<{ code: Currency; label: string }> = [
  { code: "KES", label: "Kenyan Shilling (KSh)" },
  { code: "EUR", label: "Euro (€)" },
  { code: "USD", label: "US Dollar ($)" },
  { code: "GBP", label: "British Pound (£)" },
];

interface SettingsClientProps {
  profile: {
    id: string;
    name: string;
    email: string;
    country: string;
    baseCurrency: Currency;
    createdAt: string;
  };
  accounts: Account[];
  stats: {
    accountsCount: number;
    incomeSourcesCount: number;
    goalsCount: number;
    transactionsCount: number;
  };
}

export function SettingsClient({ profile, accounts, stats }: SettingsClientProps) {
  const router = useRouter();
  const { locale, setLocale, t, formatDate } = useLanguage();

  // Profile form state
  const nameId = useId();
  const countryId = useId();
  const currGroupName = useId();
  const langGroupName = useId();
  const [name, setName] = useState(profile.name);
  const [country, setCountry] = useState(profile.country);
  const [baseCurrency, setBaseCurrency] = useState<Currency>(profile.baseCurrency);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSavingProfile, startSavingProfile] = useTransition();

  // Password form state
  const currentPwId = useId();
  const newPwId = useId();
  const confirmPwId = useId();
  const pwHelpId = useId();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isChangingPw, startChangingPw] = useTransition();

  const initials =
    name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";

  const memberSince = formatDate(profile.createdAt, {
    month: "long",
    year: "numeric",
  });

  function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileFeedback(null);

    if (!name.trim()) {
      setProfileFeedback({ type: "error", text: t.settings.nameRequired });
      return;
    }

    startSavingProfile(async () => {
      const res = await updateProfileAction({
        name: name.trim(),
        country: country.trim(),
        baseCurrency,
      });
      if (res.error) {
        setProfileFeedback({ type: "error", text: res.error });
      } else {
        setProfileFeedback({
          type: "success",
          text: t.settings.profileSaved,
        });
        router.refresh();
      }
    });
  }

  function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({ type: "error", text: t.settings.enterCurrentPassword });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: "error", text: t.settings.passwordsDoNotMatch });
      return;
    }

    startChangingPw(async () => {
      const res = await changePasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (res.error) {
        setPasswordFeedback({ type: "error", text: res.error });
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        if (res.requireRelogin) {
          setPasswordFeedback({
            type: "success",
            text: t.settings.passwordUpdatedRelogin,
          });
          router.replace("/login?message=password-updated");
        } else {
          setPasswordFeedback({
            type: "success",
            text: t.settings.passwordUpdatedSimple,
          });
        }
      }
    });
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-800 flex flex-col">
      <Header
        userName={profile.name}
        accounts={accounts}
        defaultCurrency={profile.baseCurrency}
      />

      <main className="max-w-5xl mx-auto w-full px-4 sm:px-8 py-8 flex-1 flex flex-col gap-7">
        {/* Page Heading */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
              <LuSettings className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.settings.eyebrow}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {t.settings.title}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {t.settings.subtitle}
            </p>
          </div>
        </div>

        {/* Identity Summary Banner */}
        <section className="bg-white rounded-2xl border border-[#E5EBE8] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#0F5147] to-[#1E3A8A] text-white flex items-center justify-center font-bold text-lg shadow-xs shrink-0">
              {initials}
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{name || profile.name}</h2>
              <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                <LuMail className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>{profile.email}</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {t.settings.memberSince} {memberSince}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1.5 rounded-full bg-[#F0F9F6] border border-[#D1EFE6] text-xs font-semibold text-[#0F5147]">
            <span>
              {t.settings.defaultCurrencyBadge} {baseCurrency}
            </span>
          </div>
        </section>

        {/* Two-Column Main Settings Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Profile & Preferences Form */}
          <section
            aria-labelledby="profile-settings-heading"
            className="lg:col-span-7 bg-white rounded-2xl border border-[#E5EBE8] p-6 shadow-xs space-y-5"
          >
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center">
                <LuUser className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 id="profile-settings-heading" className="text-base font-bold text-slate-900">
                  {t.settings.profileSectionTitle}
                </h2>
                <p className="text-xs text-slate-400">
                  {t.settings.profileSectionSubtitle}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor={nameId}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {t.settings.displayNameLabel}{" "}
                  <span aria-hidden="true" className="text-rose-500">*</span>
                </label>
                <input
                  id={nameId}
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (profileFeedback) setProfileFeedback(null);
                  }}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                />
              </div>

              <div>
                <label
                  htmlFor={countryId}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {t.settings.countryLabel}
                </label>
                <input
                  id={countryId}
                  name="country"
                  type="text"
                  autoComplete="country-name"
                  maxLength={100}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder={t.settings.countryPlaceholder}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                />
              </div>

              {/* Base Currency Radio Group */}
              <fieldset>
                <legend className="text-xs font-semibold text-slate-700 mb-2">
                  {t.settings.defaultCurrencyLegend}
                </legend>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CURRENCIES.map((opt) => {
                    const radioId = `${currGroupName}-${opt.code}`;
                    const checked = baseCurrency === opt.code;
                    return (
                      <div key={opt.code} className="relative">
                        <input
                          id={radioId}
                          type="radio"
                          name={currGroupName}
                          value={opt.code}
                          checked={checked}
                          onChange={() => setBaseCurrency(opt.code)}
                          className="visually-hidden peer"
                        />
                        <label
                          htmlFor={radioId}
                          className={`flex flex-col items-center justify-center min-h-[48px] rounded-xl border px-2 py-2 text-center cursor-pointer transition-all peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0F5147] ${
                            checked
                              ? "bg-[#0F5147] text-white border-[#0F5147]"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <span className="text-xs font-bold">{opt.code}</span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              {/* Display Language Radio Group (English <-> French) */}
              <fieldset>
                <legend className="text-xs font-semibold text-slate-700 mb-2">
                  {t.settings.displayLanguageLegend}
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { code: "en" as Locale, label: "English (EN)" },
                      { code: "fr" as Locale, label: "Français (FR)" },
                    ] as const
                  ).map((opt) => {
                    const radioId = `${langGroupName}-${opt.code}`;
                    const checked = locale === opt.code;
                    return (
                      <div key={opt.code} className="relative">
                        <input
                          id={radioId}
                          type="radio"
                          name={langGroupName}
                          value={opt.code}
                          checked={checked}
                          onChange={() => setLocale(opt.code)}
                          className="visually-hidden peer"
                        />
                        <label
                          htmlFor={radioId}
                          className={`flex items-center justify-center min-h-[48px] rounded-xl border px-3 py-2 text-center cursor-pointer transition-all peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0F5147] ${
                            checked
                              ? "bg-[#0F5147] text-white border-[#0F5147]"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <span className="text-xs font-bold">{opt.label}</span>
                        </label>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  {t.settings.displayLanguageHelp}
                </p>
              </fieldset>

              {profileFeedback && (
                <div
                  role={profileFeedback.type === "error" ? "alert" : "status"}
                  aria-live="polite"
                  className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
                    profileFeedback.type === "error"
                      ? "bg-rose-50 border-rose-200 text-rose-700"
                      : "bg-[#F0F9F6] border-[#D1EFE6] text-[#0F5147]"
                  }`}
                >
                  {profileFeedback.type === "error" ? (
                    <LuCircleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <LuCircleCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{profileFeedback.text}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0F5147] hover:bg-[#0C433A] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  <LuCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSavingProfile ? t.common.saving : t.settings.saveProfile}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Right: Security & Change Password */}
          <section
            aria-labelledby="security-settings-heading"
            className="lg:col-span-5 bg-white rounded-2xl border border-[#E5EBE8] p-6 shadow-xs space-y-5"
          >
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <LuShield className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 id="security-settings-heading" className="text-base font-bold text-slate-900">
                  {t.settings.securitySectionTitle}
                </h2>
                <p className="text-xs text-slate-400">
                  {t.settings.securitySectionSubtitle}
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} noValidate className="space-y-4">
              {/* Current Password */}
              <div>
                <label
                  htmlFor={currentPwId}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {t.settings.currentPasswordLabel}{" "}
                  <span aria-hidden="true" className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id={currentPwId}
                    name="currentPassword"
                    type={showCurrentPw ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (passwordFeedback) setPasswordFeedback(null);
                    }}
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-3.5 pr-11 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                  />
                  <button
                    type="button"
                    aria-pressed={showCurrentPw}
                    aria-label={showCurrentPw ? t.auth.hidePassword : t.auth.showPassword}
                    onClick={() => setShowCurrentPw((v) => !v)}
                    className="absolute right-2.5 p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                  >
                    {showCurrentPw ? (
                      <LuEyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <LuEye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div>
                <label
                  htmlFor={newPwId}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {t.settings.newPasswordLabel}{" "}
                  <span aria-hidden="true" className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id={newPwId}
                    name="newPassword"
                    type={showNewPw ? "text" : "password"}
                    autoComplete="new-password"
                    aria-describedby={pwHelpId}
                    required
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (passwordFeedback) setPasswordFeedback(null);
                    }}
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-3.5 pr-11 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                  />
                  <button
                    type="button"
                    aria-pressed={showNewPw}
                    aria-label={showNewPw ? t.auth.hidePassword : t.auth.showPassword}
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-2.5 p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                  >
                    {showNewPw ? (
                      <LuEyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <LuEye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p id={pwHelpId} className="text-[11px] text-slate-400 mt-1">
                  {t.settings.passwordRuleHint}
                </p>
              </div>

              {/* Confirm New Password */}
              <div>
                <label
                  htmlFor={confirmPwId}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {t.settings.confirmPasswordLabel}{" "}
                  <span aria-hidden="true" className="text-rose-500">*</span>
                </label>
                <input
                  id={confirmPwId}
                  name="confirmPassword"
                  type={showNewPw ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (passwordFeedback) setPasswordFeedback(null);
                  }}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                />
              </div>

              {passwordFeedback && (
                <div
                  role={passwordFeedback.type === "error" ? "alert" : "status"}
                  aria-live="polite"
                  className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
                    passwordFeedback.type === "error"
                      ? "bg-rose-50 border-rose-200 text-rose-700"
                      : "bg-[#F0F9F6] border-[#D1EFE6] text-[#0F5147]"
                  }`}
                >
                  {passwordFeedback.type === "error" ? (
                    <LuCircleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <LuCircleCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{passwordFeedback.text}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isChangingPw}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  <LuKeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isChangingPw ? t.settings.updatingPassword : t.settings.updatePassword}</span>
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Workspace Quick Management Links */}
        <section className="bg-white rounded-2xl border border-[#E5EBE8] p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">{t.settings.workspaceOverviewTitle}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Link
              href="/dashboard/accounts"
              className="rounded-xl border border-[#E5EBE8] bg-[#F8FAF9] hover:bg-[#F0F9F6] hover:border-[#0F5147]/30 p-4 transition-colors flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center shrink-0">
                <LuWallet className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">{t.settings.tileAccounts}</div>
                <div className="text-[11px] text-slate-500">
                  {stats.accountsCount} {t.settings.activeCountSuffix}
                </div>
              </div>
            </Link>

            <Link
              href="/dashboard"
              className="rounded-xl border border-[#E5EBE8] bg-[#F8FAF9] hover:bg-[#F0F9F6] hover:border-[#0F5147]/30 p-4 transition-colors flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                <LuTrendingUp className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">{t.settings.tileIncome}</div>
                <div className="text-[11px] text-slate-500">
                  {stats.incomeSourcesCount}{" "}
                  {stats.incomeSourcesCount === 1
                    ? t.settings.sourceSingle
                    : t.settings.sourcePlural}
                </div>
              </div>
            </Link>

            <Link
              href="/dashboard/goals"
              className="rounded-xl border border-[#E5EBE8] bg-[#F8FAF9] hover:bg-[#F0F9F6] hover:border-[#0F5147]/30 p-4 transition-colors flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <LuTarget className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">{t.settings.tileGoals}</div>
                <div className="text-[11px] text-slate-500">
                  {stats.goalsCount} {t.settings.activeCountSuffix}
                </div>
              </div>
            </Link>

            <Link
              href="/dashboard/transactions"
              className="rounded-xl border border-[#E5EBE8] bg-[#F8FAF9] hover:bg-[#F0F9F6] hover:border-[#0F5147]/30 p-4 transition-colors flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <LuReceipt className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">{t.settings.tileTransactions}</div>
                <div className="text-[11px] text-slate-500">
                  {stats.transactionsCount} {t.settings.recordedSuffix}
                </div>
              </div>
            </Link>
          </div>
        </section>

        {/* Data & AI Privacy Transparency */}
        <section className="bg-white rounded-2xl border border-[#E5EBE8] p-6 shadow-xs space-y-2">
          <div className="flex items-center gap-2">
            <LuShield className="w-4 h-4 text-[#0F5147]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">{t.settings.privacyTitle}</h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {t.settings.privacyBody}
          </p>
        </section>
      </main>
    </div>
  );
}
