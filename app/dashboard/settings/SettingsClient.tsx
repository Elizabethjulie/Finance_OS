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

  // Profile form state
  const nameId = useId();
  const countryId = useId();
  const currGroupName = useId();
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

  const memberSince = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(new Date(profile.createdAt));

  function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileFeedback(null);

    if (!name.trim()) {
      setProfileFeedback({ type: "error", text: "Name is required." });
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
          text: "Profile and workspace preferences saved.",
        });
        router.refresh();
      }
    });
  }

  function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({ type: "error", text: "Enter your current password." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: "error", text: "New passwords do not match." });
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
            text: "Password updated and all previous sessions revoked. Redirecting to sign in...",
          });
          router.replace("/login?message=password-updated");
        } else {
          setPasswordFeedback({
            type: "success",
            text: "Password updated successfully. Use your new password next time you sign in.",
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
              <span>Account &amp; Preferences</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Profile &amp; Settings
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage your personal profile, default workspace currency, and account security.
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
              <p className="text-[11px] text-slate-400 mt-0.5">Member since {memberSince}</p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1.5 rounded-full bg-[#F0F9F6] border border-[#D1EFE6] text-xs font-semibold text-[#0F5147]">
            <span>Default Currency: {baseCurrency}</span>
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
                  Personal Profile &amp; Workspace
                </h2>
                <p className="text-xs text-slate-400">
                  Your name shown in the header and your primary reporting currency.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor={nameId}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Display Name <span aria-hidden="true" className="text-rose-500">*</span>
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
                  Country (optional)
                </label>
                <input
                  id={countryId}
                  name="country"
                  type="text"
                  autoComplete="country-name"
                  maxLength={100}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="e.g. Kenya"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                />
              </div>

              {/* Base Currency Radio Group */}
              <fieldset>
                <legend className="text-xs font-semibold text-slate-700 mb-2">
                  Default Workspace Currency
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
                  <span>{isSavingProfile ? "Saving..." : "Save Profile"}</span>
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
                  Security &amp; Password
                </h2>
                <p className="text-xs text-slate-400">
                  Update your sign-in password anytime.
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
                  Current Password <span aria-hidden="true" className="text-rose-500">*</span>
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
                    aria-label={showCurrentPw ? "Hide current password" : "Show current password"}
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
                  New Password <span aria-hidden="true" className="text-rose-500">*</span>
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
                    aria-label={showNewPw ? "Hide new password" : "Show new password"}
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
                  At least 8 characters with at least one letter and one number.
                </p>
              </div>

              {/* Confirm New Password */}
              <div>
                <label
                  htmlFor={confirmPwId}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Confirm New Password <span aria-hidden="true" className="text-rose-500">*</span>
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
                  <span>{isChangingPw ? "Updating..." : "Update Password"}</span>
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Workspace Quick Management Links */}
        <section className="bg-white rounded-2xl border border-[#E5EBE8] p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Your Workspace Overview</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Link
              href="/dashboard/accounts"
              className="rounded-xl border border-[#E5EBE8] bg-[#F8FAF9] hover:bg-[#F0F9F6] hover:border-[#0F5147]/30 p-4 transition-colors flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center shrink-0">
                <LuWallet className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">Accounts &amp; MMFs</div>
                <div className="text-[11px] text-slate-500">{stats.accountsCount} active</div>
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
                <div className="text-xs font-bold text-slate-900">Income Baseline</div>
                <div className="text-[11px] text-slate-500">
                  {stats.incomeSourcesCount} active source{stats.incomeSourcesCount === 1 ? "" : "s"}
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
                <div className="text-xs font-bold text-slate-900">Financial Goals</div>
                <div className="text-[11px] text-slate-500">{stats.goalsCount} active</div>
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
                <div className="text-xs font-bold text-slate-900">Transactions</div>
                <div className="text-[11px] text-slate-500">{stats.transactionsCount} recorded</div>
              </div>
            </Link>
          </div>
        </section>

        {/* Data & AI Privacy Transparency */}
        <section className="bg-white rounded-2xl border border-[#E5EBE8] p-6 shadow-xs space-y-2">
          <div className="flex items-center gap-2">
            <LuShield className="w-4 h-4 text-[#0F5147]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">Privacy &amp; AI Data Handling</h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your email address, full name, password hash, and account IDs are strictly isolated to your
            account and are never sent to external AI models. Common merchants are categorized locally
            on your server; when optional AI categorization or monthly insights run via Google Gemini,
            only transaction descriptions and aggregated spending/goal summaries are processed.
            Changing your password immediately invalidates all previously signed-in sessions.
          </p>
        </section>
      </main>
    </div>
  );
}
