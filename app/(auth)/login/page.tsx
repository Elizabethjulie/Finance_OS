"use client";

import React, { Suspense, useState } from "react";
import { useFormState } from "react-dom";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { loginAction, type LoginFormState } from "./actions";
import { sanitizeCallbackUrl } from "@/lib/security/redirect";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import {
  FinanceOSLogo,
  MailIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
  ShieldIcon,
} from "@/components/ui/icons";
import { LuLock, LuCheck, LuSparkles, LuArrowRight } from "react-icons/lu";

const initialState: LoginFormState = {};

function LoginContent() {
  const { t } = useLanguage();
  const [state, formAction] = useFormState(loginAction, initialState);
  const searchParams = useSearchParams();
  const callbackUrl = sanitizeCallbackUrl(searchParams.get("callbackUrl"), "/dashboard");
  const statusMessage = searchParams.get("message");
  const justCreatedAccount = statusMessage === "account-created";
  const justUpdatedPassword = statusMessage === "password-updated";

  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex flex-col justify-between p-4 sm:p-6 text-slate-800">
      {/* Top Header */}
      <header className="max-w-6xl mx-auto w-full flex items-center justify-between py-2">
        <Link href="/" className="transition-opacity hover:opacity-90">
          <FinanceOSLogo />
        </Link>

        <div className="flex items-center gap-3 text-xs font-medium text-slate-500">
          <LanguageToggle size="compact" />
          <div className="hidden sm:flex items-center gap-1.5">
            <span>{t.auth.privateWorkspace}</span>
            <LuLock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          </div>
        </div>
      </header>

      {/* Main Login Card */}
      <main className="max-w-md w-full mx-auto my-auto py-6">
        <div className="bg-white rounded-3xl border border-[#E5EBE8] p-7 sm:p-9 shadow-xs">
          {/* Top Banner Alert */}
          {justCreatedAccount && (
            <div className="mb-6 rounded-xl bg-[#FEF9EE] border border-[#FDE68A] p-2.5 flex items-center gap-2 text-xs text-amber-900">
              <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <LuCheck className="w-2.5 h-2.5" />
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LuSparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{t.auth.accountCreatedBanner}</span>
              </span>
            </div>
          )}
          {justUpdatedPassword && (
            <div className="mb-6 rounded-xl bg-[#F0F9F6] border border-[#D1EFE6] p-2.5 flex items-center gap-2 text-xs text-[#0F5147]">
              <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <LuCheck className="w-2.5 h-2.5" />
              </span>
              <span>{t.auth.passwordUpdatedBanner}</span>
            </div>
          )}

          {/* Centered App Icon */}
          <div className="flex justify-center mb-4">
            <div className="w-12 h-12 rounded-2xl bg-[#0F5147] flex items-center justify-center text-white shadow-sm">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-6 h-6"
              >
                <path d="M4 4h16v16H4z" strokeWidth="0" fill="transparent" />
                <path d="M7 6h10" />
                <path d="M7 11h7" />
                <path d="M7 16h5" />
                <circle cx="16" cy="15" r="2.5" stroke="currentColor" strokeWidth="2" fill="none" />
              </svg>
            </div>
          </div>

          {/* Title & Subtitle */}
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t.auth.welcomeBack}</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {t.auth.loginSubtitle}
            </p>
          </div>

          {/* Form */}
          <form action={formAction} className="space-y-4" noValidate>
            <input type="hidden" name="callbackUrl" value={callbackUrl} />

            {/* Email field */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.auth.emailAddress}
              </label>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-slate-400">
                  <MailIcon className="w-4 h-4" />
                </span>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-[#0F5147] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5147]/10 transition-all placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Password field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">{t.auth.password}</label>
              </div>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-slate-400">
                  <LockIcon className="w-4 h-4" />
                </span>
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-10 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-[#0F5147] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5147]/10 transition-all placeholder:text-slate-400"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 text-slate-400 hover:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147] rounded"
                  aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                >
                  {showPassword ? (
                    <EyeOffIcon className="w-4 h-4" />
                  ) : (
                    <EyeIcon className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Session Policy Note */}
            <p className="text-[11px] text-slate-400 pt-1">
              {t.auth.sessionPolicyNote}
            </p>

            {state.error && (
              <p
                role="alert"
                className="text-xs text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200"
              >
                {state.error}
              </p>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              className="w-full mt-2 inline-flex items-center justify-center gap-2 bg-[#0F5147] hover:bg-[#0C433A] text-white py-3 rounded-xl text-sm font-semibold shadow-xs transition-all hover:shadow-md cursor-pointer"
            >
              <span>{t.auth.signInCta}</span>
              <LuArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Footer Text */}
          <p className="mt-7 text-center text-xs text-slate-500">
            {t.auth.noAccountYet}{" "}
            <Link href="/signup" className="font-semibold text-[#0F5147] hover:underline">
              {t.auth.createYourAccount}
            </Link>
          </p>
        </div>

        {/* Security Assurance Footer */}
        <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400">
          <ShieldIcon className="w-3.5 h-3.5 text-emerald-600" />
          <span>{t.auth.loginSecurityFooter}</span>
        </div>
      </main>

      <div />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAF9]" />}>
      <LoginContent />
    </Suspense>
  );
}