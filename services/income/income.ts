import { prisma } from "@/lib/db/prisma";
import type { Frequency } from "@/lib/generated/prisma/client";
import {
  createIncomeSourceSchema,
  updateIncomeSourceSchema,
  type CreateIncomeSourceInput,
  type IncomeFrequencyInput,
  type UpdateIncomeSourceInput,
} from "@/lib/validation/income";

export class IncomeSourceNotFoundError extends Error {
  constructor() {
    super("Income source not found.");
    this.name = "IncomeSourceNotFoundError";
  }
}

/**
 * Maps standard "WEEKLY" input to the Prisma enum value ("WEEEKLY") while
 * leaving all other valid frequencies unchanged.
 */
export function toPrismaFrequency(freq: IncomeFrequencyInput): Frequency {
  if (freq === "WEEKLY") return "WEEEKLY";
  return freq as Frequency;
}

export async function listIncomeSources(userId: string) {
  return prisma.incomeSource.findMany({
    where: { userId, isActive: true },
    orderBy: { createdAt: "asc" },
  });
}

async function assertOwnership(userId: string, incomeSourceId: string) {
  const existing = await prisma.incomeSource.findUnique({
    where: { id: incomeSourceId },
    select: { id: true, userId: true },
  });
  if (!existing || existing.userId !== userId) {
    throw new IncomeSourceNotFoundError();
  }
  return existing;
}

export async function createIncomeSource(userId: string, input: CreateIncomeSourceInput) {
  const data = createIncomeSourceSchema.parse(input);
  return prisma.incomeSource.create({
    data: {
      userId,
      name: data.name,
      amount: data.amount,
      currency: data.currency,
      frequency: toPrismaFrequency(data.frequency),
      isActive: true,
    },
  });
}

export async function updateIncomeSource(
  userId: string,
  incomeSourceId: string,
  input: UpdateIncomeSourceInput
) {
  await assertOwnership(userId, incomeSourceId);
  const data = updateIncomeSourceSchema.parse(input);

  return prisma.incomeSource.update({
    where: { id: incomeSourceId },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.amount !== undefined ? { amount: data.amount } : {}),
      ...(data.currency !== undefined ? { currency: data.currency } : {}),
      ...(data.frequency !== undefined ? { frequency: toPrismaFrequency(data.frequency) } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    },
  });
}

export async function deleteIncomeSource(userId: string, incomeSourceId: string) {
  await assertOwnership(userId, incomeSourceId);
  return prisma.incomeSource.delete({
    where: { id: incomeSourceId },
  });
}
