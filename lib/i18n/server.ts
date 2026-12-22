import { cookies } from "next/headers";
import { LOCALE_COOKIE_NAME, normalizeLocale, type Locale } from "./types";

/**
 * Reads the persisted user display locale from the first-party cookie on the server
 * so SSR and <html lang> render with zero hydration flash.
 */
export function getServerLocale(): Locale {
  try {
    const store = cookies();
    return normalizeLocale(store.get(LOCALE_COOKIE_NAME)?.value);
  } catch {
    return "en";
  }
}
