import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getLiveExchangeRate,
  convertCurrencyLive,
  getLiveRatesSummary,
  clearRateCache,
} from "@/services/fx/rates";
import {
  convertAmountWithRate,
  computeConsolidatedPortfolio,
} from "@/lib/finance/fx";

describe("Live FX Engine (services/fx/rates.ts)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearRateCache();
  });

  it("returns 1:1 rate when source and destination currencies are identical", async () => {
    const res = await getLiveExchangeRate("KES", "KES");
    expect(res.rateNumber).toBe(1);
    expect(res.source).toContain("Parity");
  });

  it("retrieves live exchange rate dynamically without hardcoding", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        rates: {
          KES: 142.5,
          USD: 1.08,
          GBP: 0.85,
        },
      }),
    } as unknown as Response);

    const res = await getLiveExchangeRate("EUR", "KES");
    expect(res.from).toBe("EUR");
    expect(res.to).toBe("KES");
    expect(res.rate.toFixed(1)).toBe("142.5");
    expect(res.source).toContain("Live Central Bank / Open ER Market Feed");
  });

  it("converts currency accurately using live rates and includes feed metadata", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        rates: {
          KES: 140.0,
        },
      }),
    } as unknown as Response);

    const result = await convertCurrencyLive("50.00", "EUR", "KES");
    expect(result.sourceAmount).toBe("50.00");
    expect(result.destinationAmount).toBe("7000.00");
    expect(result.rate).toBe("140.0000");
    expect(result.source).toContain("Live Central Bank / Open ER Market Feed");
    expect(result.timestamp).toBeTruthy();
  });

  it("returns bulk live rates summary for a base currency", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        rates: {
          KES: 1,
          USD: 0.0077,
          EUR: 0.0071,
          GBP: 0.0061,
        },
      }),
    } as unknown as Response);

    const summary = await getLiveRatesSummary("KES");
    expect(summary.base).toBe("KES");
    expect(summary.rates.KES).toBe(1);
    expect(summary.rates.USD).toBe(0.0077);
    expect(summary.rates.EUR).toBe(0.0071);
    expect(summary.rates.GBP).toBe(0.0061);
  });
});

describe("Deterministic FX Math (lib/finance/fx.ts)", () => {
  it("converts amounts deterministically using Decimal arithmetic", () => {
    expect(convertAmountWithRate("100.00", "129.55")).toBe("12955.00");
    expect(convertAmountWithRate("0.10", "0.20")).toBe("0.02");
    expect(() => convertAmountWithRate("100", "0")).toThrow();
  });

  it("computes consolidated portfolio estimate across multiple currencies", () => {
    // 1 KES = 0.008 USD (=> 1 USD = 125 KES), 1 KES = 0.005 EUR (=> 1 EUR = 200 KES)
    const consolidated = computeConsolidatedPortfolio(
      {
        KES: "10000.00",
        USD: "100.00",
        EUR: "50.00",
        GBP: "0.00",
      },
      "KES",
      {
        KES: 1,
        USD: 0.008,
        EUR: 0.005,
        GBP: 0.006,
      }
    );

    // 10000 + (100 * 125 = 12500) + (50 * 200 = 10000) = 32500.00
    expect(consolidated.targetCurrency).toBe("KES");
    expect(consolidated.totalConsolidated).toBe("32500.00");
    expect(consolidated.missingCurrencies).toEqual([]);
    expect(consolidated.breakdown).toHaveLength(3); // GBP skipped because 0.00
    expect(consolidated.breakdown.find((b) => b.currency === "USD")).toEqual({
      currency: "USD",
      nativeAmount: "100.00",
      convertedAmount: "12500.00",
      rateToTarget: "125.0000",
    });
  });

  it("reports missing currencies when a live rate is unavailable", () => {
    const consolidated = computeConsolidatedPortfolio(
      {
        KES: "5000.00",
        GBP: "40.00",
      },
      "KES",
      {
        KES: 1,
      }
    );

    expect(consolidated.totalConsolidated).toBe("5000.00");
    expect(consolidated.missingCurrencies).toEqual(["GBP"]);
  });
});
