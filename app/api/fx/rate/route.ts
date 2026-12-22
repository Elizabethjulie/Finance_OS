import { NextResponse } from "next/server";
import type { Currency } from "@/lib/generated/prisma/client";
import { requireUserId } from "@/lib/auth/session";
import { checkRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import {
  getLiveExchangeRate,
  convertCurrencyLive,
  getLiveRatesSummary,
} from "@/services/fx/rates";

export const dynamic = "force-dynamic";

const SUPPORTED_CURRENCIES: Currency[] = ["KES", "EUR", "USD", "GBP"];
const POSITIVE_AMOUNT_REGEX = /^\d{1,12}(\.\d{1,2})?$/;

export async function GET(request: Request) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "Unauthenticated." }, { status: 401 });
  }

  const rl = checkRateLimit(`api:fx:${userId}`, RATE_LIMITS.FX_RATE);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many exchange rate requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const { searchParams } = new URL(request.url);
  const baseParam = searchParams.get("base")?.toUpperCase() as Currency | undefined;

  if (baseParam) {
    if (!SUPPORTED_CURRENCIES.includes(baseParam)) {
      return NextResponse.json(
        { error: `Invalid base currency. Supported: ${SUPPORTED_CURRENCIES.join(", ")}` },
        { status: 400 }
      );
    }

    try {
      const summary = await getLiveRatesSummary(baseParam);
      return NextResponse.json(summary, { status: 200 });
    } catch {
      console.error("GET /api/fx/rate?base failed");
      return NextResponse.json(
        { error: "Live exchange rates are temporarily unavailable." },
        { status: 502 }
      );
    }
  }

  const from = (searchParams.get("from")?.toUpperCase() ?? "EUR") as Currency;
  const to = (searchParams.get("to")?.toUpperCase() ?? "KES") as Currency;
  const amount = searchParams.get("amount")?.trim();

  if (!SUPPORTED_CURRENCIES.includes(from) || !SUPPORTED_CURRENCIES.includes(to)) {
    return NextResponse.json(
      { error: `Invalid currency. Supported: ${SUPPORTED_CURRENCIES.join(", ")}` },
      { status: 400 }
    );
  }

  if (amount !== undefined && amount !== "") {
    if (!POSITIVE_AMOUNT_REGEX.test(amount)) {
      return NextResponse.json(
        { error: "Enter a valid non-negative amount with up to 2 decimal places." },
        { status: 400 }
      );
    }
  }

  try {
    if (amount !== undefined && amount !== "") {
      const conversion = await convertCurrencyLive(amount, from, to);
      return NextResponse.json(conversion, { status: 200 });
    }

    const fx = await getLiveExchangeRate(from, to);
    return NextResponse.json(
      {
        from: fx.from,
        to: fx.to,
        rate: fx.rate.toFixed(4),
        ratePrecise: fx.rateNumber,
        source: fx.source,
        timestamp: fx.timestamp,
      },
      { status: 200 }
    );
  } catch {
    console.error("GET /api/fx/rate failed");
    return NextResponse.json(
      { error: "Live exchange rates are temporarily unavailable." },
      { status: 502 }
    );
  }
}
