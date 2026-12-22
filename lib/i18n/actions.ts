"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE_NAME, normalizeLocale, type Locale } from "./types";

export async function setLocaleAction(nextLocale: Locale): Promise<{ locale: Locale }> {
  const safeLocale = normalizeLocale(nextLocale);
  cookies().set(LOCALE_COOKIE_NAME, safeLocale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return { locale: safeLocale };
}
