import Decimal from "decimal.js";
import { z } from "zod";
import { currencyEnum } from "./onboarding";

export const incomeFrequencyEnum = z.enum([
  "WEEKLY",
  "WEEEKLY",
  "BIWEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "ANNUALLY",
  "IRREGULAR",
]);

export type IncomeFrequencyInput = z.infer<typeof incomeFrequencyEnum>;

const positiveMoneyAmount = z
  .string()
  .trim()
  .min(1, "Amount is required.")
  .refine((val) => /^\d{1,12}(\.\d{1,2})?$/.test(val), {
    message: "Enter a valid amount (up to 2 decimal places).",
  })
  .refine((val) => new Decimal(val).gt(0), {
    message: "Amount must be greater than zero.",
  });

export const createIncomeSourceSchema = z.object({
  name: z.string().trim().min(1, "Give this income source a name.").max(100),
  amount: positiveMoneyAmount,
  currency: currencyEnum,
  frequency: incomeFrequencyEnum,
});

export const updateIncomeSourceSchema = z.object({
  name: z.string().trim().min(1, "Give this income source a name.").max(100).optional(),
  amount: positiveMoneyAmount.optional(),
  currency: currencyEnum.optional(),
  frequency: incomeFrequencyEnum.optional(),
  isActive: z.boolean().optional(),
});

export type CreateIncomeSourceInput = z.infer<typeof createIncomeSourceSchema>;
export type UpdateIncomeSourceInput = z.infer<typeof updateIncomeSourceSchema>;
