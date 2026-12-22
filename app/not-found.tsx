"use client";

import React from "react";
import Link from "next/link";
import { LuArrowLeft, LuCompass } from "react-icons/lu";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export default function NotFoundPage() {
  const { locale } = useLanguage();
  const isFr = locale === "fr";

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center p-6 text-slate-800">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[#E5EBE8] p-8 text-center shadow-xs space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center mx-auto">
          <LuCompass className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F5147]">404</p>
          <h1 className="text-xl font-bold text-slate-900">
            {isFr ? "Page introuvable" : "Page not found"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            {isFr
              ? "La page demandée n'existe pas ou a été déplacée."
              : "The page you requested does not exist or has moved."}
          </p>
        </div>
        <div className="pt-1">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0F5147] hover:bg-[#0C433A] text-white text-xs font-semibold shadow-xs"
          >
            <LuArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isFr ? "Retour au tableau de bord" : "Back to Dashboard"}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
