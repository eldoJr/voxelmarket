import { NextResponse } from "next/server";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const startedAt = Date.now();

/** Readiness check: the app is up and can reach the database. Used by Docker and uptime monitors. */
export async function GET() {
  const dbUp = await db.$queryRaw`SELECT 1`.then(
    () => true,
    () => false,
  );
  return NextResponse.json(
    {
      status: dbUp ? "ok" : "degraded",
      db: dbUp ? "up" : "down",
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? process.env.npm_package_version ?? "dev",
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    },
    { status: dbUp ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
