import { redirect } from "next/navigation";
import { requirePageUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import type { Currency } from "@/lib/generated/prisma/client";
import { listAccounts } from "@/services/account/account";
import { listCategories } from "@/services/category/category";
import { listTransactions } from "@/services/transaction/transaction";
import { TransactionsClient, type LedgerTransactionRow } from "./TransactionsClient";

interface TransactionsPageProps {
  searchParams?: {
    currency?: string;
  };
}

const VALID_CURRENCIES: readonly Currency[] = ["KES", "EUR", "USD", "GBP"];

export default async function TransactionsPage({ searchParams }: TransactionsPageProps) {
  const userId = await requirePageUserId();

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, baseCurrency: true, onboardedAt: true },
  });

  if (!user) {
    redirect("/login");
  }

  if (!user.onboardedAt) {
    redirect("/onboarding");
  }

  const rawCurrency = searchParams?.currency?.toUpperCase() as Currency | undefined;
  const selectedCurrency: Currency =
    rawCurrency && VALID_CURRENCIES.includes(rawCurrency) ? rawCurrency : user.baseCurrency;

  const [accounts, categories, txResult] = await Promise.all([
    listAccounts(userId),
    listCategories(userId),
    listTransactions(userId, { limit: 200 }),
  ]);

  const serializedRows: LedgerTransactionRow[] = txResult.items.map((tx) => ({
    id: tx.id,
    accountId: tx.accountId,
    accountName: tx.account?.name ?? "Account",
    transferAccountId: tx.transferAccountId,
    transferAccountName: tx.transferAccount?.name ?? null,
    categoryId: tx.categoryId,
    categoryName: tx.category?.name ?? null,
    type: tx.type,
    amount: tx.amount,
    currency: tx.currency,
    description: tx.description,
    notes: tx.notes ?? null,
    date: tx.date instanceof Date ? tx.date.toISOString() : String(tx.date),
  }));

  return (
    <TransactionsClient
      user={{
        name: user.name,
        baseCurrency: user.baseCurrency,
      }}
      accounts={accounts}
      categories={categories}
      transactions={serializedRows}
      hasMoreOnServer={Boolean(txResult.nextCursor)}
      selectedCurrency={selectedCurrency}
    />
  );
}
