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

/**
 * Updates an account's metadata and/or reconciles its balance deterministically.
 *
 * When `desiredBalance` is provided, computes the account's current ledger
 * balance from its existing `openingBalance` and non-deleted transactions, then
 * shifts `openingBalance` by `(desiredBalance - currentBalance)` in Decimal.js.
 * This ensures `currentBalance === desiredBalance` immediately without polluting
 * monthly spending/income reports with synthetic adjustment transactions.
 */
export async function updateAccount(
  userId: string,
  accountId: string,
  input: UpdateAccountInput
) {
  const existing = await getOwnedAccount(userId, accountId);
  const parsed = updateAccountSchema.parse(input);
  const { desiredBalance, openingBalance, ...restFields } = parsed;

  let nextOpeningBalance: string | undefined = openingBalance;

  if (desiredBalance !== undefined) {
    const txs = await prisma.transaction.findMany({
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
    nextOpeningBalance = formatAmount(existingOpeningDec.plus(delta));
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
