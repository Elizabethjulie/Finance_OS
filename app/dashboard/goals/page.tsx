import { redirect } from "next/navigation";
import { requirePageUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import type { Currency } from "@/lib/generated/prisma/client";
import { listAccounts } from "@/services/account/account";
import { listGoalsWithProgress, listGoalContributions } from "@/services/goal/goal";
import { GoalsClient } from "./GoalsClient";

interface GoalsPageProps {
  searchParams?: {
    currency?: string;
  };
}

const VALID_CURRENCIES: readonly Currency[] = ["KES", "EUR", "USD", "GBP"];

export default async function GoalsPage({ searchParams }: GoalsPageProps) {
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

  const [accounts, goals, contributions] = await Promise.all([
    listAccounts(userId),
    listGoalsWithProgress(userId),
    listGoalContributions(userId),
  ]);

  return (
    <GoalsClient
      user={{
        name: user.name,
        baseCurrency: user.baseCurrency,
      }}
      accounts={accounts}
      goals={goals}
      contributions={contributions}
      selectedCurrency={selectedCurrency}
    />
  );
}
