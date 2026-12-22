"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { getDictionary } from "./index";
import { setLocaleAction } from "./actions";
import {
  DEFAULT_LOCALE,
  getIntlLocale,
  LOCALE_COOKIE_NAME,
  normalizeLocale,
  type Dictionary,
  type Locale,
} from "./types";

interface LanguageContextValue {
  locale: Locale;
  intlLocale: string;
  t: Dictionary;
  setLocale: (next: Locale) => void;
  formatDate: (
    date: Date | string,
    options?: Intl.DateTimeFormatOptions
  ) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  locale: DEFAULT_LOCALE,
  intlLocale: getIntlLocale(DEFAULT_LOCALE),
  t: getDictionary(DEFAULT_LOCALE),
  setLocale: () => {},
  formatDate: (date, options) =>
    new Intl.DateTimeFormat("en-US", options).format(
      typeof date === "string" ? new Date(date) : date
    ),
});

interface LanguageProviderProps {
  initialLocale: Locale;
  children: React.ReactNode;
}

export function LanguageProvider({ initialLocale, children }: LanguageProviderProps) {
  const [locale, setLocaleState] = useState<Locale>(normalizeLocale(initialLocale));

  const setLocale = useCallback((next: Locale) => {
    const safe = normalizeLocale(next);
    setLocaleState(safe);

    if (typeof document !== "undefined") {
      document.documentElement.lang = safe;
      document.cookie = `${LOCALE_COOKIE_NAME}=${safe}; Path=/; Max-Age=31536000; SameSite=Lax`;
    }

    // Persist server-side cookie asynchronously for future SSR requests
    void setLocaleAction(safe).catch(() => {
      // Non-fatal: client cookie already updated
    });
  }, []);

  const value = useMemo<LanguageContextValue>(() => {
    const intlLocale = getIntlLocale(locale);
    const t = getDictionary(locale);
    return {
      locale,
      intlLocale,
      t,
      setLocale,
      formatDate: (date, options) => {
        const d = typeof date === "string" ? new Date(date) : date;
        if (Number.isNaN(d.getTime())) return "";
        return new Intl.DateTimeFormat(intlLocale, options).format(d);
      },
    };
  }, [locale, setLocale]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
