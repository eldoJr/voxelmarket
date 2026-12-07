"use client";

import { useEffect } from "react";
import "./globals.css";

/** Last-resort error screen for render errors in the root layout. Reports to Sentry. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) void import("@sentry/nextjs").then((S) => S.captureException(error));
  }, [error]);

  return (
    <html lang="en">
      <body className="grid min-h-dvh place-items-center px-4 font-sans antialiased">
        <div className="w-full max-w-[22rem]">
          <h1 className="text-xl font-medium leading-tight tracking-tight">Something went wrong</h1>
          <p className="mt-1 text-sm text-muted">
            The error was reported. Try again, or come back in a moment.
          </p>
          {error.digest && <p className="mt-3 font-mono text-xs text-muted">Ref: {error.digest}</p>}
          <button
            onClick={reset}
            className="mt-6 inline-flex h-8 items-center rounded-control bg-accent px-3 text-sm font-medium text-accent-fg"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
