import * as Sentry from "@sentry/node";

const dsn = process.env.SENTRY_DSN;

// Imported first by src/ws/index.ts. Disabled unless SENTRY_DSN is set.
Sentry.init({
  dsn,
  enabled: !!dsn,
  environment: process.env.NODE_ENV ?? "development",
  serverName: "voxelmarket-ws",
  tracesSampleRate: 0,
});

export { Sentry };
