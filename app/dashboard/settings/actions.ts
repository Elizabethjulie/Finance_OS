"use server";

import { ZodError } from "zod";
import { revalidatePath } from "next/cache";
import { signOut } from "@/auth";
import { requireUserId } from "@/lib/auth/session";
import {
  changeUserPassword,
  InvalidCurrentPasswordError,
  updateUserProfile,
  UserNotFoundError,
} from "@/services/profile/profile";
import { checkRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import type {
  ChangePasswordInput,
  UpdateProfileInput,
} from "@/lib/validation/profile";

export interface SettingsActionState {
  success?: boolean;
  requireRelogin?: boolean;
  error?: string;
}

export async function updateProfileAction(
  input: UpdateProfileInput
): Promise<SettingsActionState> {
  try {
    const userId = await requireUserId();
    await updateUserProfile(userId, input);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/accounts");
    revalidatePath("/dashboard/transactions");
    revalidatePath("/dashboard/budgets");
    revalidatePath("/dashboard/goals");
    revalidatePath("/dashboard/insights");
    return { success: true };
  } catch (err) {
    if (err instanceof ZodError) {
      return { error: err.issues[0]?.message ?? "Please check your profile details." };
    }
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return { error: "Please log in to continue." };
    }
    console.error("updateProfileAction failed");
    return { error: "Could not save profile changes. Please try again." };
  }
}

export async function changePasswordAction(
  input: ChangePasswordInput
): Promise<SettingsActionState> {
  try {
    const userId = await requireUserId();
    const rl = checkRateLimit(`pwchange:${userId}`, RATE_LIMITS.PASSWORD_CHANGE);
    if (!rl.allowed) {
      return {
        error: "Too many password change attempts. Please wait a few minutes and try again.",
      };
    }

    await changeUserPassword(userId, input);
    await signOut({ redirect: false });
    return { success: true, requireRelogin: true };
  } catch (err) {
    if (err instanceof ZodError) {
      return { error: err.issues[0]?.message ?? "Please check your password details." };
    }
    if (err instanceof InvalidCurrentPasswordError || err instanceof UserNotFoundError) {
      return { error: err.message };
    }
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return { error: "Please log in to continue." };
    }
    console.error("changePasswordAction failed");
    return { error: "Could not update password. Please try again." };
  }
}
