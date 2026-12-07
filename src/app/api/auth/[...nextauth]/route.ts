import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { handlers } from "@/auth";
import { safeRedirect } from "@/lib/safe-redirect";
import { db } from "@/server/db";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60 * 1000;

/**
 * Wraps the email-code callback with a per-email attempt limit.
 * After MAX_ATTEMPTS wrong codes, all pending codes for that email are deleted,
 * so the user must request a new one.
 */
async function GET(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  if (!pathname.endsWith("/callback/resend")) return handlers.GET(req);

  const email = searchParams.get("email")?.trim().toLowerCase();
  if (!email) return handlers.GET(req);

  const now = new Date();
  const existing = await db.loginAttempt.findUnique({ where: { identifier: email } });
  const fresh = !existing || now.getTime() - existing.windowStart.getTime() > WINDOW_MS;

  if (!fresh && existing.count >= MAX_ATTEMPTS) {
    await db.verificationToken.deleteMany({ where: { identifier: email } });
    return NextResponse.redirect(new URL("/login?error=TooManyAttempts", req.url));
  }

  const res = await handlers.GET(req);
  const failed = res.headers.get("location")?.includes("error=") ?? false;

  if (failed) {
    await db.loginAttempt.upsert({
      where: { identifier: email },
      create: { identifier: email, count: 1, windowStart: now },
      update: fresh ? { count: 1, windowStart: now } : { count: { increment: 1 } },
    });
    const back = new URL("/login/verify", req.url);
    back.searchParams.set("email", email);
    back.searchParams.set("callbackUrl", safeRedirect(searchParams.get("callbackUrl")));
    back.searchParams.set("error", "1");
    return NextResponse.redirect(back);
  } else {
    await db.loginAttempt.deleteMany({ where: { identifier: email } });
  }
  return res;
}

export { GET };
export const { POST } = handlers;
