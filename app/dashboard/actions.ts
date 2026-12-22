"use server";

import { ZodError, z } from "zod";
import { revalidatePath } from "next/cache";
import { signOut } from "@/auth";
import { requireUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import {
  createTransaction,
  CurrencyMismatchError,
  CrossCurrencyTransferNotSupportedError,
} from "@/services/transaction/transaction";
import {
  createAccount,
  updateAccount,
  archiveAccount,
  AccountNotFoundError,
  AccountCurrencyLockedError,
} from "@/services/account/account";
import { CategoryNotFoundError } from "@/services/category/category";
import {
  createIncomeSource,
  updateIncomeSource,
  deleteIncomeSource,
  IncomeSourceNotFoundError,
} from "@/services/income/income";
import { suggestCategoryForUser, recordCategoryRule } from "@/services/ai/categorization";
import { createTransactionSchema, type CreateTransactionInput } from "@/lib/validation/transactions";
import {
  createAccountSchema,
  updateAccountSchema,
  type CreateAccountInput,
  type UpdateAccountInput,
} from "@/lib/validation/accounts";
import {
  createIncomeSourceSchema,
  updateIncomeSourceSchema,
  type CreateIncomeSourceInput,
  type UpdateIncomeSourceInput,
} from "@/lib/validation/income";
import { checkRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";

const suggestCategoryInputSchema = z.object({
  description: z.string().trim().min(1, "Description is required.").max(200),
  amount: z.string().trim().max(20).optional(),
  currency: z.enum(["KES", "EUR", "USD", "GBP"]).optional(),
});

function toSafeActionError(err: unknown, fallback: string): string {
  if (err instanceof ZodError) {
    return err.issues[0]?.message ?? fallback;
  }
  if (err instanceof Error && err.message === "UNAUTHENTICATED") {
    return "Please log in to continue.";
  }
  if (
    err instanceof AccountNotFoundError ||
    err instanceof AccountCurrencyLockedError ||
    err instanceof CategoryNotFoundError ||
    err instanceof CurrencyMismatchError ||
    err instanceof CrossCurrencyTransferNotSupportedError ||
    err instanceof IncomeSourceNotFoundError
  ) {
    return err.message;
  }
  return fallback;
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}

export async function createTransactionAction(
  input: CreateTransactionInput & { categoryName?: string }
) {
  try {
    const userId = await requireUserId();
    const rawInput = { ...input };

    if (!rawInput.categoryId && input.categoryName) {
      const name = input.categoryName.trim();
      const cat = await prisma.category.findFirst({
        where: {
          OR: [{ userId }, { userId: null, isDefault: true }],
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (cat) {
        rawInput.categoryId = cat.id;
      } else {
        const cats = await prisma.category.findMany({
          where: { OR: [{ userId }, { userId: null, isDefault: true }] },
          select: { id: true, name: true },
        });
        const lowerName = name.toLowerCase();
        const matched = cats.find((c) => {
          const cLower = c.name.toLowerCase();
          return lowerName.includes(cLower) || cLower.includes(lowerName);
        });
        if (matched) rawInput.categoryId = matched.id;
      }
    }

    const data = createTransactionSchema.parse(rawInput);
    const result = await createTransaction(userId, data);

    if (data.categoryId && data.description) {
      await recordCategoryRule(userId, data.description, data.categoryId);
    }

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/transactions");
    revalidatePath("/dashboard/accounts");
    revalidatePath("/dashboard/budgets");
    revalidatePath("/dashboard/insights");
    return { success: true, transaction: result };
  } catch (err: unknown) {
    console.error("createTransactionAction failed");
    return { error: toSafeActionError(err, "Failed to create transaction.") };
  }
}

export async function suggestCategoryAction(input: {
  description: string;
  amount?: string;
  currency?: "KES" | "EUR" | "USD" | "GBP";
}) {
  try {
    const userId = await requireUserId();
    const rl = checkRateLimit(`ai:cat:${userId}`, RATE_LIMITS.AI_CATEGORIZE);
    if (!rl.allowed) {
      return { error: "Too many category suggestions requested. Please wait a moment." };
    }

    const parsed = suggestCategoryInputSchema.parse(input);
    const suggestion = await suggestCategoryForUser(userId, parsed);
    return { success: true, suggestion };
  } catch (err: unknown) {
    console.error("suggestCategoryAction failed");
    return { error: toSafeActionError(err, "Failed to suggest category.") };
  }
}

export async function createAccountAction(input: CreateAccountInput) {
  try {
    const userId = await requireUserId();
    const data = createAccountSchema.parse(input);
    const result = await createAccount(userId, data);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/accounts");
    revalidatePath("/dashboard/transactions");
    return { success: true, account: result };
  } catch (err: unknown) {
    console.error("createAccountAction failed");
    return { error: toSafeActionError(err, "Failed to create account.") };
  }
}

export async function updateAccountAction(
  accountId: string,
  input: UpdateAccountInput
) {
  try {
    const userId = await requireUserId();
    const data = updateAccountSchema.parse(input);
    const result = await updateAccount(userId, accountId, data);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/accounts");
    revalidatePath("/dashboard/transactions");
    revalidatePath("/dashboard/goals");
    revalidatePath("/dashboard/insights");
    return { success: true, account: result };
  } catch (err: unknown) {
    console.error("updateAccountAction failed");
    return { error: toSafeActionError(err, "Failed to update account.") };
  }
}

export async function archiveAccountAction(accountId: string) {
  try {
    const userId = await requireUserId();
    await archiveAccount(userId, accountId);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/accounts");
    revalidatePath("/dashboard/transactions");
    revalidatePath("/dashboard/goals");
    return { success: true };
  } catch (err: unknown) {
    console.error("archiveAccountAction failed");
    return { error: toSafeActionError(err, "Failed to archive account.") };
  }
}

export async function createIncomeSourceAction(input: CreateIncomeSourceInput) {
  try {
    const userId = await requireUserId();
    const data = createIncomeSourceSchema.parse(input);
    const result = await createIncomeSource(userId, data);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/budgets");
    revalidatePath("/dashboard/insights");
    return { success: true, incomeSource: result };
  } catch (err: unknown) {
    console.error("createIncomeSourceAction failed");
    return { error: toSafeActionError(err, "Failed to add income source.") };
  }
}

export async function updateIncomeSourceAction(
  incomeSourceId: string,
  input: UpdateIncomeSourceInput
) {
  try {
    const userId = await requireUserId();
    const data = updateIncomeSourceSchema.parse(input);
    const result = await updateIncomeSource(userId, incomeSourceId, data);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/budgets");
    revalidatePath("/dashboard/insights");
    return { success: true, incomeSource: result };
  } catch (err: unknown) {
    console.error("updateIncomeSourceAction failed");
    return { error: toSafeActionError(err, "Failed to update income source.") };
  }
}

export async function deleteIncomeSourceAction(incomeSourceId: string) {
  try {
    const userId = await requireUserId();
    await deleteIncomeSource(userId, incomeSourceId);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/budgets");
    revalidatePath("/dashboard/insights");
    return { success: true };
  } catch (err: unknown) {
    console.error("deleteIncomeSourceAction failed");
    return { error: toSafeActionError(err, "Failed to delete income source.") };
  }
}

export async function logPaydayAction(input: {
  accountId: string;
  amount: string;
  currency: "KES" | "EUR" | "USD" | "GBP";
  description: string;
  date?: string;
}) {
  try {
    const userId = await requireUserId();
    const parsed = createTransactionSchema.parse({
      accountId: input.accountId,
      type: "INCOME",
      amount: input.amount,
      currency: input.currency,
      description: input.description.trim() || "Monthly Salary",
      date: input.date || new Date().toISOString(),
    });
    const tx = await createTransaction(userId, parsed);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/accounts");
    revalidatePath("/dashboard/transactions");
    revalidatePath("/dashboard/budgets");
    revalidatePath("/dashboard/insights");
    return { success: true, transaction: tx };
  } catch (err: unknown) {
    console.error("logPaydayAction failed");
    return { error: toSafeActionError(err, "Failed to log payday deposit.") };
  }
}

export async function syncBalancesAction() {
  await requireUserId();
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/accounts");
  revalidatePath("/dashboard/transactions");
  return { success: true, syncedAt: new Date().toISOString() };
}

export async function updateBaseCurrencyAction(currency: "KES" | "EUR" | "USD" | "GBP") {
  try {
    const userId = await requireUserId();
    const validCurrencies = ["KES", "EUR", "USD", "GBP"] as const;
    if (!validCurrencies.includes(currency)) {
      return { error: "Invalid currency selected." };
    }
    await prisma.user.update({
      where: { id: userId },
      data: { baseCurrency: currency },
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/transactions");
    revalidatePath("/dashboard/accounts");
    revalidatePath("/dashboard/budgets");
    revalidatePath("/dashboard/goals");
    revalidatePath("/dashboard/insights");
    return { success: true };
  } catch (err: unknown) {
    console.error("updateBaseCurrencyAction failed");
    return { error: toSafeActionError(err, "Failed to update currency.") };
  }
}
