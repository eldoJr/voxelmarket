import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { safeRedirect } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Enter your code" };

export default function VerifyPage({
  searchParams,
}: {
  searchParams: { email?: string; callbackUrl?: string; error?: string };
}) {
  const email = searchParams.email?.trim().toLowerCase();
  if (!email) redirect("/login");
  const callbackUrl = safeRedirect(searchParams.callbackUrl);

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-[22rem]">
        <h1 className="text-xl font-medium leading-tight tracking-tight">
          Enter your code
        </h1>
        <p className="mt-1 text-sm text-muted">
          We sent a 6-digit code to{" "}
          <span className="text-foreground">{email}</span>. It expires in 10
          minutes.
        </p>

        {searchParams.error && (
          <p
            role="alert"
            className="hairline mt-4 rounded-control bg-surface px-3 py-2 text-xs"
          >
            Wrong or expired code. Try again.
          </p>
        )}

        {/*
          Plain GET form: the browser calls the Auth.js callback directly so the
          session cookie is set on the browser. A server-action redirect would be
          followed on the server and the cookie would be lost.
        */}
        <form
          method="GET"
          action="/api/auth/callback/resend"
          className="mt-6 space-y-2"
        >
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <label htmlFor="token" className="text-xs font-medium">
            Code
          </label>
          <input
            id="token"
            name="token"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            autoFocus
            placeholder="000000"
            className="hairline h-9 w-full rounded-control bg-raised px-3 text-center font-mono text-base tracking-[0.5em] placeholder:text-muted/50"
          />
          <Button className="w-full">Verify</Button>
        </form>

        <Link
          href="/login"
          className="mt-4 inline-block text-xs text-muted hover:text-foreground"
        >
          Use a different email
        </Link>
      </div>
    </main>
  );
}
