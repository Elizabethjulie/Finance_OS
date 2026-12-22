import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { fr } from "@/lib/i18n/dictionaries/fr";
import {
  getDictionary,
  getIntlLocale,
  normalizeLocale,
} from "@/lib/i18n";
import { generateDeterministicFallbackInsights } from "@/lib/ai/gemini";

function collectLeafPaths(obj: unknown, prefix = ""): string[] {
  if (Array.isArray(obj)) {
    return obj.map((_, idx) => `${prefix}[${idx}]`);
  }
  if (obj && typeof obj === "object") {
    return Object.entries(obj).flatMap(([key, val]) =>
      collectLeafPaths(val, prefix ? `${prefix}.${key}` : key)
    );
  }
  return [prefix];
}

function collectLeafStrings(obj: unknown, prefix = ""): Array<[string, string]> {
  if (Array.isArray(obj)) {
    return obj.map((v, idx) => [`${prefix}[${idx}]`, String(v)]);
  }
  if (obj && typeof obj === "object") {
    return Object.entries(obj).flatMap(([key, val]) =>
      collectLeafStrings(val, prefix ? `${prefix}.${key}` : key)
    );
  }
  return [[prefix, String(obj)]];
}

describe("Bilingual i18n Dictionaries (EN <-> FR)", () => {
  it("maintains 100% key parity between English and French dictionaries", () => {
    const enKeys = collectLeafPaths(en).sort();
    const frKeys = collectLeafPaths(fr).sort();

    expect(frKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(100);
  });

  it("contains zero empty or whitespace-only translation strings in EN or FR", () => {
    for (const [key, value] of collectLeafStrings(en)) {
      expect(value.trim().length, `EN key "${key}" must not be empty`).toBeGreaterThan(0);
    }
    for (const [key, value] of collectLeafStrings(fr)) {
      expect(value.trim().length, `FR key "${key}" must not be empty`).toBeGreaterThan(0);
    }
  });

  it("provides all 12 localized month names for both EN and FR", () => {
    expect(en.months).toHaveLength(12);
    expect(fr.months).toHaveLength(12);
    expect(en.months[0]).toBe("January");
    expect(fr.months[0]).toBe("Janvier");
    expect(fr.months[11]).toBe("Décembre");
  });

  it("normalizes locale values safely and maps to Intl locale codes", () => {
    expect(normalizeLocale("en")).toBe("en");
    expect(normalizeLocale("EN")).toBe("en");
    expect(normalizeLocale("fr")).toBe("fr");
    expect(normalizeLocale("fr-FR")).toBe("fr");
    expect(normalizeLocale("FR-CA")).toBe("fr");
    expect(normalizeLocale("es")).toBe("en");
    expect(normalizeLocale(null)).toBe("en");
    expect(normalizeLocale(undefined)).toBe("en");

    expect(getIntlLocale("en")).toBe("en-US");
    expect(getIntlLocale("fr")).toBe("fr-FR");
    expect(getDictionary("fr").nav.overview).toBe("Aperçu");
    expect(getDictionary("en").nav.overview).toBe("Overview");
  });

  it("generates French deterministic fallback insights when locale is 'fr'", () => {
    const frInsights = generateDeterministicFallbackInsights({
      period: { year: 2026, month: 12 },
      currency: "KES",
      locale: "fr",
      summary: {
        income: "50000.00",
        spending: "30000.00",
        saved: "10000.00",
        invested: "0.00",
        netCashFlow: "20000.00",
        topCategories: [],
      },
      budget: null,
      goals: [],
    });

    expect(frInsights[0]?.title).toContain("positif");
    expect(frInsights[0]?.summary).toContain("20000.00 KES");
  });
});
