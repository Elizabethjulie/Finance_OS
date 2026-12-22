import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireUserId } from "@/lib/auth/session";
import {
  deleteIncomeSource,
  IncomeSourceNotFoundError,
  updateIncomeSource,
} from "@/services/income/income";
import { formatAmount, toDecimal } from "@/lib/finance/money";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: { incomeSourceId: string } }
) {
  try {
    const userId = await requireUserId();
    const body = await request.json();
    const updated = await updateIncomeSource(userId, context.params.incomeSourceId, body);
    return NextResponse.json(
      {
        incomeSource: {
          ...updated,
          amount: formatAmount(toDecimal(String(updated.amount))),
        },
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthenticated." }, { status: 401 });
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid income update." },
        { status: 400 }
      );
    }
    if (err instanceof IncomeSourceNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    console.error("PATCH /api/income-sources/[incomeSourceId] failed:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: { incomeSourceId: string } }
) {
  try {
    const userId = await requireUserId();
    await deleteIncomeSource(userId, context.params.incomeSourceId);
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthenticated." }, { status: 401 });
    }
    if (err instanceof IncomeSourceNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    console.error("DELETE /api/income-sources/[incomeSourceId] failed:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
