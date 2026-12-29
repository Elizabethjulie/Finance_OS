"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  LuBell,
  LuTriangleAlert,
  LuInfo,
  LuCircleCheck,
  LuRefreshCw,
  LuCheck,
  LuX,
} from "react-icons/lu";
import type { FinancialNotification } from "@/lib/finance/notifications";
import { useLanguage } from "@/lib/i18n/LanguageContext";

const READ_STORAGE_KEY = "finance-os:read-notification-ids";

function loadReadIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === "string"));
    }
  } catch {
    // Ignore storage access failures
  }
  return new Set();
}

function saveReadIds(ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(Array.from(ids).slice(-100)));
  } catch {
    // Ignore storage access failures
  }
}

export function NotificationsDropdown() {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<FinancialNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
    } catch {
      setError("Could not refresh alerts right now.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setReadIds(loadReadIds());
    fetchNotifications();
  }, [fetchNotifications]);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [isOpen]);

  const unreadNotifications = notifications.filter((n) => !readIds.has(n.id));
  const unreadCount = unreadNotifications.length;
  const hasWarning = unreadNotifications.some((n) => n.severity === "warning");

  function markAsRead(id: string) {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveReadIds(next);
      return next;
    });
  }

  function markAllRead() {
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const n of notifications) {
        next.add(n.id);
      }
      saveReadIds(next);
      return next;
    });
  }

  function handleToggle() {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      fetchNotifications();
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications (all caught up)"
        }
        className="p-2 text-slate-500 hover:text-slate-900 rounded-full hover:bg-slate-100 relative transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
      >
        <LuBell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold text-white flex items-center justify-center ring-2 ring-white ${
              hasWarning ? "bg-amber-600" : "bg-[#0F5147]"
            }`}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed left-3 right-3 top-14 sm:top-auto sm:left-auto sm:right-0 sm:absolute mt-1 sm:mt-2 sm:w-[22rem] bg-white rounded-2xl shadow-xl border border-[#E5EBE8] z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-[#F8FAF9]">
            <div>
              <h2 className="text-xs font-bold text-slate-900">{t.notifications.title}</h2>
              <p className="text-[10px] text-slate-500">
                {t.nav.budgets} &bull; {t.nav.goals} &bull; {t.nav.transactions}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold text-[#0F5147] hover:bg-[#E8F5F1] transition-colors cursor-pointer"
                >
                  <LuCheck className="w-3 h-3" aria-hidden="true" />
                  <span>{t.notifications.markAllRead}</span>
                </button>
              )}
              <button
                type="button"
                onClick={fetchNotifications}
                disabled={isLoading}
                aria-label={t.notifications.refreshAria}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                <LuRefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#0F5147]" : ""}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {error && (
              <div className="p-4 text-xs text-rose-600 text-center">{error}</div>
            )}

            {!error && notifications.length === 0 ? (
              <div className="p-6 text-center space-y-1.5">
                <div className="w-9 h-9 rounded-full bg-[#E8F5F1] text-[#0F5147] flex items-center justify-center mx-auto">
                  <LuCircleCheck className="w-4 h-4" aria-hidden="true" />
                </div>
                <p className="text-xs font-semibold text-slate-800">{t.notifications.emptyTitle}</p>
                <p className="text-[11px] text-slate-400">
                  {t.notifications.emptyBody}
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const isRead = readIds.has(item.id);
                const Icon =
                  item.severity === "warning"
                    ? LuTriangleAlert
                    : item.severity === "success"
                    ? LuCircleCheck
                    : LuInfo;
                const iconStyle =
                  item.severity === "warning"
                    ? "bg-amber-50 text-amber-700"
                    : item.severity === "success"
                    ? "bg-[#E8F5F1] text-[#0F5147]"
                    : "bg-sky-50 text-sky-700";

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 flex items-start gap-3 transition-colors ${
                      isRead ? "bg-white opacity-70" : "bg-[#F8FAF9]/70"
                    } hover:bg-[#F0F9F6]/60`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconStyle}`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>

                    <Link
                      href={item.href}
                      onClick={() => {
                        markAsRead(item.id);
                        setIsOpen(false);
                      }}
                      className="flex-1 min-w-0"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {item.title}
                        </span>
                        {!isRead && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0F5147] shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {item.message}
                      </p>
                    </Link>

                    {!isRead && (
                      <button
                        type="button"
                        onClick={() => markAsRead(item.id)}
                        aria-label={`Dismiss ${item.title}`}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                      >
                        <LuX className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
