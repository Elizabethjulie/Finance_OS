import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { formatAmount, toDecimal } from "@/lib/finance/money";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") ?? "").trim().slice(0, 100);

    if (!query) {
      return NextResponse.json(
        { transactions: [], accounts: [], goals: [], categories: [] },
        { status: 200 }
      );
    }

    const [transactions, accounts, goals, categories] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          userId,
          deletedAt: null,
          OR: [
            { description: { contains: query, mode: "insensitive" } },
            { notes: { contains: query, mode: "insensitive" } },
            { category: { name: { contains: query, mode: "insensitive" } } },
            { account: { name: { contains: query, mode: "insensitive" } } },
          ],
        },
        include: {
          account: { select: { name: true } },
          category: { select: { name: true } },
        },
        orderBy: [{ date: "desc" }, { id: "desc" }],
        take: 8,
      }),
      prisma.account.findMany({
        where: {
          userId,
          isArchived: false,
          name: { contains: query, mode: "insensitive" },
        },
        orderBy: { createdAt: "asc" },
        take: 5,
      }),
      prisma.goal.findMany({
        where: {
          userId,
          isArchived: false,
          name: { contains: query, mode: "insensitive" },
        },
        orderBy: { targetDate: "asc" },
        take: 5,
      }),
      prisma.category.findMany({
        where: {
          OR: [{ userId }, { userId: null, isDefault: true }],
          name: { contains: query, mode: "insensitive" },
        },
        orderBy: { name: "asc" },
        take: 5,
      }),
    ]);

    return NextResponse.json(
      {
        transactions: transactions.map((tx) => ({
          id: tx.id,
          description: tx.description,
          amount: formatAmount(toDecimal(String(tx.amount))),
          currency: tx.currency,
          type: tx.type,
          date: tx.date.toISOString(),
          accountName: tx.account?.name ?? "Account",
          categoryName: tx.category?.name ?? null,
        })),
        accounts: accounts.map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          currency: a.currency,
        })),
        goals: goals.map((g) => ({
          id: g.id,
          name: g.name,
          type: g.type,
          currency: g.currency,
          targetAmount: formatAmount(toDecimal(String(g.targetAmount))),
          targetDate: g.targetDate.toISOString(),
        })),
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          isDefault: c.isDefault,
        })),
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthenticated." }, { status: 401 });
    }
    console.error("GET /api/search failed:", err);
    return NextResponse.json({ error: "Search failed." }, { status: 500 });
  }
}
