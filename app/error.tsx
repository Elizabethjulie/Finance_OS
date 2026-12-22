"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { LuCircleAlert, LuRefreshCw, LuArrowLeft } from "react-icons/lu";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { locale } = useLanguage();
  const isFr = locale === "fr";

  useEffect(() => {
    console.error("Application error boundary triggered", error.digest ?? "");
  }, [error]);

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center p-6 text-slate-800">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[#E5EBE8] p-8 text-center shadow-xs space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <LuCircleAlert className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-slate-900">
            {isFr ? "Une erreur inattendue s'est produite" : "Something went wrong"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            {isFr
              ? "Vos données financières sont en sécurité. Réessayez ou revenez au tableau de bord."
              : "Your financial records are safe. Try refreshing this view or return to your overview."}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0F5147] hover:bg-[#0C433A] text-white text-xs font-semibold cursor-pointer"
          >
            <LuRefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isFr ? "Réessayer" : "Try again"}</span>
          </button>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
          >
            <LuArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isFr ? "Retour à l'aperçu" : "Back to Overview"}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
