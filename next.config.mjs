import { withSentryConfig } from "@sentry/nextjs/config";

const supabaseHost = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).hostname : null;

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lets a verification build run without clobbering the dev server's .next folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Self-contained server bundle for Docker. Vercel ignores this.
  output: "standalone",
  experimental: {
    // Next 14 needs this to load src/instrumentation.ts (Sentry server/edge init).
    instrumentationHook: true,
  },
  images: {
    // Public thumbnails from Supabase Storage.
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // Source maps are uploaded only when a token is configured (e.g. on Vercel/CI).
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  silent: !process.env.CI,
  telemetry: false,
});
