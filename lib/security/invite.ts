import crypto from "node:crypto";

/**
 * Returns true when signups must supply a valid SIGNUP_INVITE_CODE.
 * Always true in production (fail-closed) or whenever SIGNUP_INVITE_CODE is configured.
 */
export function isInviteCodeRequired(): boolean {
  const configured = process.env.SIGNUP_INVITE_CODE?.trim() ?? "";
  return configured.length > 0 || process.env.NODE_ENV === "production";
}

function timingSafeEqualString(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/**
 * Verifies a user-provided invite code against process.env.SIGNUP_INVITE_CODE
 * using constant-time SHA-256 digest comparison.
 *
 * - Production with no SIGNUP_INVITE_CODE configured: fails closed.
 * - Development/test with no SIGNUP_INVITE_CODE configured: allows open local signup.
 * - Any environment with SIGNUP_INVITE_CODE configured: requires exact match.
 */
export function verifySignupInviteCode(
  provided?: string | null
): { ok: true } | { ok: false; error: string } {
  const expected = process.env.SIGNUP_INVITE_CODE?.trim() ?? "";

  if (!expected) {
    if (process.env.NODE_ENV === "production") {
      return {
        ok: false,
        error: "Signups are currently invite-only. Please contact the workspace owner.",
      };
    }
    return { ok: true };
  }

  const candidate = (provided ?? "").trim();
  if (!candidate || !timingSafeEqualString(candidate, expected)) {
    return {
      ok: false,
      error: "Invalid or missing invite code.",
    };
  }

  return { ok: true };
}
