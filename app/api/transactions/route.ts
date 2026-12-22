import { NextResponse } from "next/server";
import { ZodError, z } from "zod";
import { requireUserId } from "@/lib/auth/session";
import {
  createTransactionSchema,
  transactionTypeEnum,
} from "@/lib/validation/transactions";
import { AccountNotFoundError } from "@/services/account/account";
import { CategoryNotFoundError } from "@/services/category/category";
import {
  listTransactions,
  createTransaction,
  CurrencyMismatchError,
  CrossCurrencyTransferNotSupportedError,
} from "@/services/transaction/transaction";
import { formatAmount, toDecimal } from "@/lib/finance/money";

export const dynamic = "force-dynamic";

const isoDateParam = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Provide a valid ISO date for date filters.",
  });

const listTransactionsQuerySchema = z.object({
  from: isoDateParam.optional(),
  to: isoDateParam.optional(),
  categoryId: z.string().trim().min(1).max(64).optional(),
  accountId: z.string().trim().min(1).max(64).optional(),
  type: transactionTypeEnum.optional(),
  cursor: z.string().trim().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export async function GET(request: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(request.url);

    const parsed = listTransactionsQuerySchema.safeParse({
      from: searchParams.get("from") ?? undefined,
      to: searchParams.get("to") ?? undefined,
      categoryId: searchParams.get("categoryId") ?? undefined,
      accountId: searchParams.get("accountId") ?? undefined,
      type: searchParams.get("type") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid query parameters." },
        { status: 400 }
      );
    }

    const result = await listTransactions(userId, parsed.data);

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthenticated." }, { status: 401 });
    }
    if (err instanceof AccountNotFoundError || err instanceof CategoryNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    console.error("GET /api/transactions failed");
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const userId = await requireUserId();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const input = createTransactionSchema.parse(body);
    const tx = await createTransaction(userId, input);
    return NextResponse.json(
      {
        transaction: {
          ...tx,
          amount: formatAmount(toDecimal(String(tx.amount))),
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
        { error: err.issues[0]?.message ?? "Invalid transaction details." },
        { status: 400 }
      );
    }
    if (err instanceof AccountNotFoundError || err instanceof CategoryNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (
      err instanceof CurrencyMismatchError ||
      err instanceof CrossCurrencyTransferNotSupportedError
    ) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    console.error("POST /api/transactions failed");
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
