import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireUserId } from "@/lib/auth/session";
import { createIncomeSource, listIncomeSources } from "@/services/income/income";
import { formatAmount, toDecimal } from "@/lib/finance/money";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const userId = await requireUserId();
    const sources = await listIncomeSources(userId);
    return NextResponse.json(
      {
        incomeSources: sources.map((s) => ({
          ...s,
          amount: formatAmount(toDecimal(String(s.amount))),
        })),
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthenticated." }, { status: 401 });
    }
    console.error("GET /api/income-sources failed:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const userId = await requireUserId();
    const body = await request.json();
    const created = await createIncomeSource(userId, body);
    return NextResponse.json(
      {
        incomeSource: {
          ...created,
          amount: formatAmount(toDecimal(String(created.amount))),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthenticated." }, { status: 401 });
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid income source details." },
        { status: 400 }
      );
    }
    console.error("POST /api/income-sources failed:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
