/**
 * Validates and normalizes post-login redirect targets to prevent Open Redirects (CWE-601).
 * Only allows safe relative paths on the same origin (e.g. "/dashboard", "/dashboard/budgets?currency=KES").
 */
export function sanitizeCallbackUrl(
  raw: unknown,
  fallback = "/dashboard"
): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();

  // Must start with a single forward slash; reject protocol-relative ("//"), backslashes, or control chars.
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const baseOrigin = "https://finance-os.local";
    const parsed = new URL(trimmed, baseOrigin);
    if (parsed.origin !== baseOrigin) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
