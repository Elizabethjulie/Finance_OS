import { z } from "zod";
import { currencyEnum } from "./onboarding";

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(100, "Name is too long."),
  country: z
    .string()
    .trim()
    .max(100, "Country name is too long.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  baseCurrency: currencyEnum.optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(72, "New password is too long.")
      .regex(/[A-Za-z]/, "New password must include at least one letter.")
      .regex(/[0-9]/, "New password must include at least one number."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New passwords do not match.",
    path: ["confirmPassword"],
  });

export type UpdateProfileInput = z.input<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
