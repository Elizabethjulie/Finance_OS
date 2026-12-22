import { prisma } from "@/lib/db/prisma";
import {
  createAccountSchema,
  updateAccountSchema,
  type CreateAccountInput,
  type UpdateAccountInput,
} from "@/lib/validation/accounts";
import { computeAccountBalance, type TxRow } from "@/lib/finance/balance";
import { formatAmount, toDecimal } from "@/lib/finance/money";

export async function listAccounts(userId: string) {
  return prisma.account.findMany({
    where: { userId, isArchived: false },
    orderBy: { createdAt: "asc" },
  });
}

export async function createAccount(userId: string, input: CreateAccountInput) {
  const data = createAccountSchema.parse(input);
  return prisma.account.create({
    data: {
      userId,
      name: data.name,
      type: data.type,
      currency: data.currency,
      openingBalance: data.openingBalance,
    },
  });
}

export class AccountNotFoundError extends Error {
  constructor() {
    super("Account not found.");
    this.name = "AccountNotFoundError";
  }
}

export class AccountCurrencyLockedError extends Error {
  constructor() {
    super("Cannot change an account's currency after transactions have been recorded.");
    this.name = "AccountCurrencyLockedError";
  }
}

async function getOwnedAccount(userId: string, accountId: string) {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      userId: true,
      currency: true,
      openingBalance: true,
      isArchived: true,
    },
  });
  if (!account || account.userId !== userId) {
    throw new AccountNotFoundError();
  }
  return account;
}

export async function updateAccount(
  userId: string,
  accountId: string,
  input: UpdateAccountInput
) {
  const existing = await getOwnedAccount(userId, accountId);
  const parsed = updateAccountSchema.parse(input);
  const { desiredBalance, openingBalance, ...restFields } = parsed;

  if (restFields.currency && restFields.currency !== existing.currency) {
    const existingTxCount = await prisma.transaction.count({
      where: {
        userId,
        deletedAt: null,
        OR: [{ accountId }, { transferAccountId: accountId }],
      },
    });
    if (existingTxCount > 0) {
      throw new AccountCurrencyLockedError();
    }
  }

  let nextOpeningBalance: string | undefined = openingBalance;

  if (desiredBalance !== undefined) {
    const runReconcile = async (db: typeof prisma) => {
      const txs = await db.transaction.findMany({
        where: {
          userId,
          deletedAt: null,
          OR: [{ accountId }, { transferAccountId: accountId }],
        },
        select: {
          type: true,
          amount: true,
          currency: true,
          accountId: true,
          transferAccountId: true,
          deletedAt: true,
        },
      });

      const txRows: TxRow[] = txs.map((tx) => ({
        type: tx.type,
        amount: formatAmount(toDecimal(String(tx.amount))),
        currency: tx.currency,
        accountId: tx.accountId,
        transferAccountId: tx.transferAccountId,
        deletedAt: tx.deletedAt,
      }));

      const existingOpeningDec = toDecimal(String(existing.openingBalance ?? "0"));
      const currentBalanceDec = toDecimal(
        computeAccountBalance(
          {
            id: existing.id,
            currency: existing.currency,
            openingBalance: formatAmount(existingOpeningDec),
          },
          txRows
        )
      );
      const desiredDec = toDecimal(desiredBalance);
      const delta = desiredDec.minus(currentBalanceDec);
      const reconciledOpening = formatAmount(existingOpeningDec.plus(delta));

      return db.account.update({
        where: { id: accountId },
        data: {
          ...restFields,
          openingBalance: reconciledOpening,
        },
      });
    };

    if (typeof prisma.$transaction === "function") {
      return prisma.$transaction((tx) => runReconcile(tx as unknown as typeof prisma));
    }
    return runReconcile(prisma);
  }

  return prisma.account.update({
    where: { id: accountId },
    data: {
      ...restFields,
      ...(nextOpeningBalance !== undefined ? { openingBalance: nextOpeningBalance } : {}),
    },
  });
}

export async function archiveAccount(userId: string, accountId: string) {
  await getOwnedAccount(userId, accountId);
  return prisma.account.update({
    where: { id: accountId },
    data: { isArchived: true },
  });
}
