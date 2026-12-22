import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db/prisma";
import { isMatchingPasswordVersion } from "@/lib/security/session-version";

/**
 * Verifies the active session and ensures its password version token still matches
 * the user's current passwordHash in PostgreSQL. If the user changed their password
 * or was deleted, any previously issued JWT is rejected immediately.
 */
async function resolveVerifiedSession() {
  const session = await auth();
  const userId = session?.user?.id;
  const tokenPwv = session?.user?.pwv;

  if (!userId || !tokenPwv) {
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });

  if (!dbUser || !isMatchingPasswordVersion(dbUser.passwordHash, tokenPwv)) {
    return null;
  }

  return session;
}

/**
 * Returns the authenticated user's id, taken only from the verified
 * session — never from any client-supplied field. Throws "UNAUTHENTICATED"
 * if the session is missing or revoked.
 */
export async function requireUserId(): Promise<string> {
  const session = await resolveVerifiedSession();
  if (!session?.user?.id) {
    throw new Error("UNAUTHENTICATED");
  }
  return session.user.id;
}

/**
 * Use inside Server Component pages: redirects cleanly to /login when a session
 * is missing or was revoked (e.g., after a password change).
 */
export async function requirePageUserId(): Promise<string> {
  try {
    return await requireUserId();
  } catch {
    redirect("/login");
  }
}

export async function getCurrentUser() {
  const session = await resolveVerifiedSession();
  if (!session?.user) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
  };
}