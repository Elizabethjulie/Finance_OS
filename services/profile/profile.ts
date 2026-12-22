import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";
import {
  changePasswordSchema,
  updateProfileSchema,
  type ChangePasswordInput,
  type UpdateProfileInput,
} from "@/lib/validation/profile";

export class UserNotFoundError extends Error {
  constructor() {
    super("User account not found.");
    this.name = "UserNotFoundError";
  }
}

export class InvalidCurrentPasswordError extends Error {
  constructor() {
    super("Current password is incorrect.");
    this.name = "InvalidCurrentPasswordError";
  }
}

export async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      country: true,
      baseCurrency: true,
      createdAt: true,
      onboardedAt: true,
    },
  });
  if (!user) {
    throw new UserNotFoundError();
  }
  return user;
}

export async function updateUserProfile(userId: string, rawInput: UpdateProfileInput) {
  const data = updateProfileSchema.parse(rawInput);

  return prisma.user.update({
    where: { id: userId },
    data: {
      name: data.name,
      ...(data.country !== undefined ? { country: data.country } : {}),
      ...(data.baseCurrency !== undefined ? { baseCurrency: data.baseCurrency } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      country: true,
      baseCurrency: true,
    },
  });
}

export async function changeUserPassword(userId: string, rawInput: ChangePasswordInput) {
  const data = changePasswordSchema.parse(rawInput);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });
  if (!user) {
    throw new UserNotFoundError();
  }

  const valid = await bcrypt.compare(data.currentPassword, user.passwordHash);
  if (!valid) {
    throw new InvalidCurrentPasswordError();
  }

  const nextHash = await bcrypt.hash(data.newPassword, 12);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: nextHash },
  });

  return { success: true };
}
