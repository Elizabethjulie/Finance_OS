import { redirect } from "next/navigation";
import { requirePageUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { listAccounts } from "@/services/account/account";
import { listAccountsWithBalances } from "@/services/account/balances";
import { AccountsClient } from "./AccountsClient";

export default async function AccountsPage() {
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

  const [accounts, balancesResult] = await Promise.all([
    listAccounts(userId),
    listAccountsWithBalances(userId),
  ]);

  return (
    <AccountsClient
      user={{
        name: user.name,
        baseCurrency: user.baseCurrency,
      }}
      accounts={accounts}
      accountBalances={balancesResult.accounts}
    />
  );
}

