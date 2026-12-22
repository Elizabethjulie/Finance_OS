import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeCallbackUrl } from "@/lib/security/redirect";
import {
  isInviteCodeRequired,
  verifySignupInviteCode,
} from "@/lib/security/invite";
import {
  computePasswordVersion,
  isMatchingPasswordVersion,
} from "@/lib/security/session-version";
import {
  checkRateLimit,
  clearRateLimitStore,
} from "@/lib/security/rate-limit";
import { createTransactionSchema } from "@/lib/validation/transactions";
import { createAccountSchema } from "@/lib/validation/accounts";

const { mockRequireUserId, mockCategoryCount } = vi.hoisted(() => ({
  mockRequireUserId: vi.fn(),
  mockCategoryCount: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  requireUserId: mockRequireUserId,
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    category: {
      count: mockCategoryCount,
    },
  },
}));

import { GET as fxRateGET } from "@/app/api/fx/rate/route";
import { POST as signupPOST } from "@/app/api/auth/signup/route";
import { GET as healthGET } from "@/app/api/health/route";

describe("Open Redirect Protection (sanitizeCallbackUrl)", () => {
  it("allows safe relative internal paths with query params and hashes", () => {
    expect(sanitizeCallbackUrl("/dashboard")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("/dashboard/budgets?currency=KES#top")).toBe(
      "/dashboard/budgets?currency=KES#top"
    );
    expect(sanitizeCallbackUrl("  /dashboard/settings  ")).toBe("/dashboard/settings");
  });

  it("rejects external URLs, protocol-relative URLs, backslashes, and dangerous schemes", () => {
    expect(sanitizeCallbackUrl("https://evil.example/phish")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("http://evil.example")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("//evil.example/dashboard")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("/\\evil.example")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("javascript:alert(1)")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("/dashboard\r\nSet-Cookie: a=b")).toBe("/dashboard");
    expect(sanitizeCallbackUrl("")).toBe("/dashboard");
    expect(sanitizeCallbackUrl(null)).toBe("/dashboard");
  });
});

describe("Invite-Only Signup Gate (lib/security/invite.ts)", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    clearRateLimitStore();
  });

  it("enforces exact invite code match when SIGNUP_INVITE_CODE is configured", () => {
    process.env.SIGNUP_INVITE_CODE = "FINANCE-SECRET-2026";

    expect(isInviteCodeRequired()).toBe(true);
    expect(verifySignupInviteCode("FINANCE-SECRET-2026")).toEqual({ ok: true });
    expect(verifySignupInviteCode("  FINANCE-SECRET-2026  ")).toEqual({ ok: true });
    expect(verifySignupInviteCode("wrong-code").ok).toBe(false);
    expect(verifySignupInviteCode("").ok).toBe(false);
    expect(verifySignupInviteCode(undefined).ok).toBe(false);
  });

  it("fails closed in production when SIGNUP_INVITE_CODE is unset", () => {
    delete process.env.SIGNUP_INVITE_CODE;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";

    expect(isInviteCodeRequired()).toBe(true);
    const res = verifySignupInviteCode("anything");
    expect(res.ok).toBe(false);
  });

  it("POST /api/auth/signup returns 403 when SIGNUP_INVITE_CODE is required and missing or invalid", async () => {
    process.env.SIGNUP_INVITE_CODE = "INVITE-ONLY-99";

    const res = await signupPOST(
      new Request("http://localhost:3000/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Stranger",
          email: "stranger@example.com",
          password: "Password123",
          inviteCode: "WRONG-CODE",
        }),
      })
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toContain("invite code");
  });
});

describe("Password Version Session Revocation", () => {
  it("matches identical passwordHash and immediately invalidates after hash rotation", () => {
    const oldHash = "$2a$12$oldHashExampleValue012345678901234567890123456789012";
    const newHash = "$2a$12$newHashExampleValue987654321098765432109876543210987";

    const oldTokenVersion = computePasswordVersion(oldHash);
    expect(isMatchingPasswordVersion(oldHash, oldTokenVersion)).toBe(true);
    expect(isMatchingPasswordVersion(newHash, oldTokenVersion)).toBe(false);
    expect(isMatchingPasswordVersion(oldHash, undefined)).toBe(false);
    expect(isMatchingPasswordVersion(oldHash, "")).toBe(false);
  });
});

describe("Sliding-Window Rate Limiter", () => {
  beforeEach(() => {
    clearRateLimitStore();
  });

  it("allows up to the configured limit and blocks subsequent attempts with Retry-After", () => {
    const config = { limit: 3, windowMs: 60_000 };

    expect(checkRateLimit("test:key", config).allowed).toBe(true);
    expect(checkRateLimit("test:key", config).allowed).toBe(true);
    expect(checkRateLimit("test:key", config).allowed).toBe(true);

    const blocked = checkRateLimit("test:key", config);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe("Authenticated FX Endpoint & Decimal(14, 2) Overflow Guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRateLimitStore();
  });

  it("GET /api/fx/rate returns 401 when unauthenticated", async () => {
    mockRequireUserId.mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const res = await fxRateGET(
      new Request("http://localhost:3000/api/fx/rate?from=EUR&to=KES")
    );
    expect(res.status).toBe(401);
  });

  it("rejects monetary amounts exceeding PostgreSQL Decimal(14, 2) 12-digit limit", () => {
    const txOverflow = createTransactionSchema.safeParse({
      accountId: "acc_1",
      type: "EXPENSE",
      amount: "1234567890123.00", // 13 integer digits
      currency: "KES",
      description: "Overflow test",
      date: "2026-12-22T10:00:00.000Z",
    });
    expect(txOverflow.success).toBe(false);

    const accOverflow = createAccountSchema.safeParse({
      name: "Huge Bank",
      type: "BANK",
      currency: "KES",
      openingBalance: "9999999999999.99",
    });
    expect(accOverflow.success).toBe(false);
  });
});

describe("Production Health Probe (/api/health)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 ok when database is reachable", async () => {
    mockCategoryCount.mockResolvedValueOnce(13);
    const res = await healthGET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.database).toBe("connected");
  });

  it("returns 503 degraded without leaking internal error details when database fails", async () => {
    mockCategoryCount.mockRejectedValueOnce(
      new Error("FATAL: password authentication failed for user secret_user")
    );
    const res = await healthGET();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.status).toBe("degraded");
    expect(body.database).toBe("unavailable");
    expect(JSON.stringify(body)).not.toContain("secret_user");
    expect(JSON.stringify(body)).not.toContain("password");
  });
});
