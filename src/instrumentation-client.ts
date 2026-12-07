// Browser error tracking. NEXT_PUBLIC_SENTRY_DSN is inlined at build time, so
// without a DSN this whole block is removed and the SDK is never downloaded.
// With a DSN, the SDK loads in its own chunk after startup instead of in every page bundle.
// Errors only: no session replay or feedback widget.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  void import("@sentry/nextjs").then((Sentry) =>
    Sentry.init({
      dsn,
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: 0.1,
    }),
  );
}

export {};
