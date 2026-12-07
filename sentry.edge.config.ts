import * as Sentry from "@sentry/nextjs";

const dsn = process.env.SENTRY_DSN;

// Edge runtime (middleware). Disabled unless SENTRY_DSN is set.
Sentry.init({
  dsn,
  enabled: !!dsn,
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  tracesSampleRate: 0.1,
});
