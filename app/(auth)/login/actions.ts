"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthError, CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";
import { loginSchema } from "@/lib/validation/auth";
import { sanitizeCallbackUrl } from "@/lib/security/redirect";
import {
  checkRateLimit,
  extractClientIpFromHeaders,
  RATE_LIMITS,
} from "@/lib/security/rate-limit";

export interface LoginFormState {
  error?: string;
}

export async function loginAction(
  _prevState: LoginFormState,
  formData: FormData
): Promise<LoginFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Please check your details." };
  }

  const clientIp = extractClientIpFromHeaders(headers());
  const rlIp = checkRateLimit(`login:ip:${clientIp}`, RATE_LIMITS.LOGIN);
  const rlEmail = checkRateLimit(
    `login:email:${parsed.data.email}`,
    RATE_LIMITS.LOGIN
  );
  if (!rlIp.allowed || !rlEmail.allowed) {
    return {
      error: "Too many sign-in attempts. Please wait a few minutes and try again.",
    };
  }

  const callbackUrl = sanitizeCallbackUrl(formData.get("callbackUrl"), "/dashboard");

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirect: false,
    });
  } catch (err) {
    if (
      err instanceof CredentialsSignin ||
      (err instanceof AuthError && err.type === "CredentialsSignin")
    ) {
      // Deliberately generic: never reveal whether the email exists.
      return { error: "Incorrect email or password." };
    }
    console.error("login failed");
    return { error: "Something went wrong on our end. Please try again." };
  }

  redirect(callbackUrl);
}