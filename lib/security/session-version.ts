import crypto from "node:crypto";

/**
 * Derives a non-reversible, keyed session version token from a user's passwordHash.
 * Changing the password produces a new bcrypt hash and random salt, immediately
 * invalidating all previously issued JWTs without exposing passwordHash or
 * requiring an extra database migration.
 */
export function computePasswordVersion(passwordHash: string): string {
  const secret = process.env.AUTH_SECRET || "finance-os-dev-fallback";
  return crypto
    .createHmac("sha256", secret)
    .update(passwordHash, "utf8")
    .digest("hex")
    .slice(0, 24);
}

export function isMatchingPasswordVersion(
  passwordHash: string,
  tokenVersion: string | undefined | null
): boolean {
  if (!tokenVersion) return false;
  const expected = computePasswordVersion(passwordHash);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(tokenVersion, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
