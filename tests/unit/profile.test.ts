import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  changePasswordSchema,
  updateProfileSchema,
} from "@/lib/validation/profile";

const { mockUserFindUnique, mockUserUpdate } = vi.hoisted(() => ({
  mockUserFindUnique: vi.fn(),
  mockUserUpdate: vi.fn(),
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    user: {
      findUnique: mockUserFindUnique,
      update: mockUserUpdate,
    },
  },
}));

import {
  changeUserPassword,
  getUserProfile,
  InvalidCurrentPasswordError,
  updateUserProfile,
  UserNotFoundError,
} from "@/services/profile/profile";

describe("updateProfileSchema", () => {
  it("accepts valid name, country, and baseCurrency and trims strings", () => {
    const parsed = updateProfileSchema.parse({
      name: "  Muthoni Wanjiku  ",
      country: "  Kenya  ",
      baseCurrency: "KES",
    });

    expect(parsed).toEqual({
      name: "Muthoni Wanjiku",
      country: "Kenya",
      baseCurrency: "KES",
    });
  });

  it("normalizes empty or whitespace country to null", () => {
    const parsed = updateProfileSchema.parse({
      name: "Muthoni",
      country: "   ",
    });

    expect(parsed.country).toBeNull();
  });

  it("rejects empty or whitespace-only name", () => {
    expect(updateProfileSchema.safeParse({ name: "" }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("rejects unsupported baseCurrency", () => {
    expect(
      updateProfileSchema.safeParse({
        name: "Muthoni",
        baseCurrency: "JPY",
      }).success
    ).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("accepts a valid password change payload", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "OldPassword1",
      newPassword: "NewPassword2",
      confirmPassword: "NewPassword2",
    });

    expect(result.success).toBe(true);
  });

  it("rejects short passwords, missing letters, missing digits, and mismatched confirmations", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "short1",
        confirmPassword: "short1",
      }).success
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "12345678",
        confirmPassword: "12345678",
      }).success
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "lettersonly",
        confirmPassword: "lettersonly",
      }).success
    ).toBe(false);

    const mismatch = changePasswordSchema.safeParse({
      currentPassword: "OldPassword1",
      newPassword: "NewPassword2",
      confirmPassword: "DifferentPassword2",
    });
    expect(mismatch.success).toBe(false);
  });
});

describe("profile service", () => {
  beforeEach(() => {
    mockUserFindUnique.mockReset();
    mockUserUpdate.mockReset();
  });

  it("getUserProfile returns safe fields without passwordHash and throws when missing", async () => {
    mockUserFindUnique.mockResolvedValueOnce({
      id: "user_1",
      name: "Muthoni",
      email: "muthoni@example.com",
      country: "Kenya",
      baseCurrency: "KES",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      onboardedAt: new Date("2026-01-01T00:05:00.000Z"),
    });

    const profile = await getUserProfile("user_1");
    expect(profile.name).toBe("Muthoni");
    expect("passwordHash" in profile).toBe(false);
    expect(mockUserFindUnique).toHaveBeenCalledWith({
      where: { id: "user_1" },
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

    mockUserFindUnique.mockResolvedValueOnce(null);
    await expect(getUserProfile("missing_user")).rejects.toBeInstanceOf(
      UserNotFoundError
    );
  });

  it("updateUserProfile updates Prisma user and omits passwordHash from select", async () => {
    mockUserUpdate.mockResolvedValueOnce({
      id: "user_1",
      name: "Muthoni M.",
      email: "muthoni@example.com",
      country: "Kenya",
      baseCurrency: "EUR",
    });

    const updated = await updateUserProfile("user_1", {
      name: "  Muthoni M. ",
      country: "Kenya",
      baseCurrency: "EUR",
    });

    expect(updated).toEqual({
      id: "user_1",
      name: "Muthoni M.",
      email: "muthoni@example.com",
      country: "Kenya",
      baseCurrency: "EUR",
    });
    expect(mockUserUpdate).toHaveBeenCalledWith({
      where: { id: "user_1" },
      data: {
        name: "Muthoni M.",
        country: "Kenya",
        baseCurrency: "EUR",
      },
      select: {
        id: true,
        name: true,
        email: true,
        country: true,
        baseCurrency: true,
      },
    });
  });

  it("changeUserPassword rejects wrong current password with InvalidCurrentPasswordError", async () => {
    const existingHash = await bcrypt.hash("CorrectPass1", 4);
    mockUserFindUnique.mockResolvedValueOnce({
      id: "user_1",
      passwordHash: existingHash,
    });

    await expect(
      changeUserPassword("user_1", {
        currentPassword: "WrongPassword1",
        newPassword: "NewPassword2",
        confirmPassword: "NewPassword2",
      })
    ).rejects.toBeInstanceOf(InvalidCurrentPasswordError);

    expect(mockUserUpdate).not.toHaveBeenCalled();
  });

  it("changeUserPassword throws UserNotFoundError when user does not exist", async () => {
    mockUserFindUnique.mockResolvedValueOnce(null);

    await expect(
      changeUserPassword("missing_user", {
        currentPassword: "CorrectPass1",
        newPassword: "NewPassword2",
        confirmPassword: "NewPassword2",
      })
    ).rejects.toBeInstanceOf(UserNotFoundError);

    expect(mockUserUpdate).not.toHaveBeenCalled();
  });

  it("changeUserPassword hashes and persists new password when current password matches", async () => {
    const existingHash = await bcrypt.hash("CorrectPass1", 4);
    mockUserFindUnique.mockResolvedValueOnce({
      id: "user_1",
      passwordHash: existingHash,
    });
    mockUserUpdate.mockResolvedValueOnce({ id: "user_1" });

    const res = await changeUserPassword("user_1", {
      currentPassword: "CorrectPass1",
      newPassword: "FreshPassword9",
      confirmPassword: "FreshPassword9",
    });

    expect(res).toEqual({ success: true });
    expect(mockUserUpdate).toHaveBeenCalledTimes(1);

    const updateArg = mockUserUpdate.mock.calls[0]?.[0];
    expect(updateArg.where).toEqual({ id: "user_1" });
    expect(typeof updateArg.data.passwordHash).toBe("string");
    expect(updateArg.data.passwordHash).not.toBe("FreshPassword9");
    expect(await bcrypt.compare("FreshPassword9", updateArg.data.passwordHash)).toBe(
      true
    );
  });
});
