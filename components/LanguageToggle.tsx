"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { Locale } from "@/lib/i18n/types";

interface LanguageToggleProps {
  size?: "compact" | "default";
}

export function LanguageToggle({ size = "compact" }: LanguageToggleProps) {
  const { locale, setLocale, t } = useLanguage();

  const options: ReadonlyArray<{ code: Locale; short: string; full: string }> = [
    { code: "en", short: "EN", full: t.common.english },
    { code: "fr", short: "FR", full: t.common.french },
  ];

  return (
    <div
      role="group"
      aria-label={t.common.languageLabel}
      className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200/70 p-0.5"
    >
      {options.map((opt) => {
        const active = locale === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            aria-pressed={active}
            aria-label={opt.full}
            title={opt.full}
            onClick={() => setLocale(opt.code)}
            className={`rounded-full font-semibold transition-all cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147] ${
              size === "compact" ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
            } ${
              active
                ? "bg-[#0F5147] text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {opt.short}
          </button>
        );
      })}
    </div>
  );
}
