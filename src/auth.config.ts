import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe config (no Prisma). Shared by middleware and the full config in auth.ts.
 * Providers that need the database adapter (email) are added in auth.ts.
 */
export default {
  providers: [],
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    authorized({ auth, request }) {
      const path = request.nextUrl.pathname;
      const isProtected = path.startsWith("/dashboard") || path.startsWith("/scenes");
      return isProtected ? !!auth?.user : true;
    },
  },
} satisfies NextAuthConfig;
