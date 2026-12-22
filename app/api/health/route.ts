import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

/**
 * Lightweight readiness probe for production monitoring (Vercel / uptime checks).
 * Checks database connectivity without exposing credentials, schema details, or error traces.
 */
export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await prisma.category.count();
    return NextResponse.json(
      { status: "ok", database: "connected", timestamp },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", database: "unavailable", timestamp },
      { status: 503 }
    );
  }
}
