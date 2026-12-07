import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import { Button } from "@/components/ui/button";
import { safeRedirect } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { callbackUrl?: string; error?: string };
}) {
  const redirectTo = safeRedirect(searchParams.callbackUrl);
  const session = await auth();
  if (session?.user) redirect(redirectTo);

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-[22rem]">
        <Link href="/" className="mb-6 block text-sm font-medium tracking-tight">
          VoxelMarket
        </Link>
        <h1 className="text-xl font-medium leading-tight tracking-tight">
          Sign in
        </h1>
        <p className="mt-1 text-sm text-muted">
          No password. We email you a 6-digit code.
        </p>

        {searchParams.error && (
          <p
            role="alert"
            className="hairline mt-4 rounded-control bg-surface px-3 py-2 text-xs"
          >
            {searchParams.error === "TooManyAttempts"
              ? "Too many wrong codes. Request a new one."
              : searchParams.error === "Send"
                ? "We couldn't send a code to that address. Check it and try again."
                : "That code is invalid or expired. Request a new one."}
          </p>
        )}

        <form
          className="mt-6 space-y-2"
          action={async (formData: FormData) => {
            "use server";
            const email = String(formData.get("email") ?? "").trim().toLowerCase();
            // With redirect: false, Auth.js returns its target URL instead of
            // redirecting. A send failure (e.g. Resend rejects the address) shows up as ?error=.
            const result = await signIn("resend", { email, redirect: false });
            if (typeof result === "string" && result.includes("error=")) {
              redirect(`/login?error=Send&callbackUrl=${encodeURIComponent(redirectTo)}`);
            }
            const params = new URLSearchParams({ email, callbackUrl: redirectTo });
            redirect(`/login/verify?${params}`);
          }}
        >
          <label htmlFor="email" className="text-xs font-medium">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@studio.com"
            className="hairline h-8 w-full rounded-control bg-raised px-3 text-sm placeholder:text-muted/70"
          />
          <Button className="w-full">Email me a code</Button>
        </form>
      </div>
    </main>
  );
}
