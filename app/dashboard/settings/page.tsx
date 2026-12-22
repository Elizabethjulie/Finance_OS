import { redirect } from "next/navigation";
import { requirePageUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { listAccounts } from "@/services/account/account";
import { getUserProfile } from "@/services/profile/profile";
import { SettingsClient } from "./SettingsClient";

export default async function SettingsPage() {
  const userId = await requirePageUserId();

  let profile;
  try {
    profile = await getUserProfile(userId);
  } catch {
    redirect("/login");
  }

  if (!profile.onboardedAt) {
    redirect("/onboarding");
  }

  const [accounts, incomeSourcesCount, goalsCount, transactionsCount] = await Promise.all([
    listAccounts(userId),
    prisma.incomeSource.count({ where: { userId, isActive: true } }),
    prisma.goal.count({ where: { userId, isArchived: false } }),
    prisma.transaction.count({ where: { userId, deletedAt: null } }),
  ]);

  return (
    <SettingsClient
      profile={{
        id: profile.id,
        name: profile.name,
        email: profile.email,
        country: profile.country ?? "",
        baseCurrency: profile.baseCurrency,
        createdAt: profile.createdAt.toISOString(),
      }}
      accounts={accounts}
      stats={{
        accountsCount: accounts.length,
        incomeSourcesCount,
        goalsCount,
        transactionsCount,
      }}
    />
  );
}
