"use server";

import { revalidatePath } from "next/cache";
import { signOut } from "@/auth";
import { requireUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { createTransaction } from "@/services/transaction/transaction";
import { createAccount, updateAccount, archiveAccount, AccountNotFoundError } from "@/services/account/account";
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

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}

export async function createTransactionAction(input: CreateTransactionInput & { categoryName?: string }) {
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

    // Record merchant habit in user's long-term memory (non-blocking)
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
    console.error("createTransactionAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to create transaction" };
  }
}

export async function suggestCategoryAction(input: {
  description: string;
  amount?: string;
  currency?: "KES" | "EUR" | "USD" | "GBP";
}) {
  try {
    const userId = await requireUserId();
    const suggestion = await suggestCategoryForUser(userId, input);
    return { success: true, suggestion };
  } catch (err: unknown) {
    console.error("suggestCategoryAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to suggest category" };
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
    console.error("createAccountAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to create account" };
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
    if (err instanceof AccountNotFoundError) {
      return { error: err.message };
    }
    console.error("updateAccountAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to update account" };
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
    if (err instanceof AccountNotFoundError) {
      return { error: err.message };
    }
    console.error("archiveAccountAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to archive account" };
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
    console.error("createIncomeSourceAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to add income source" };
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
    if (err instanceof IncomeSourceNotFoundError) {
      return { error: err.message };
    }
    console.error("updateIncomeSourceAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to update income source" };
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
    if (err instanceof IncomeSourceNotFoundError) {
      return { error: err.message };
    }
    console.error("deleteIncomeSourceAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to delete income source" };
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
    console.error("logPaydayAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to log payday deposit" };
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
      return { error: "Invalid currency selected" };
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
    console.error("updateBaseCurrencyAction error:", err);
    return { error: err instanceof Error ? err.message : "Failed to update currency" };
  }
}
