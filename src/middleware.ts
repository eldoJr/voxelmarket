import NextAuth from "next-auth";
import authConfig from "@/auth.config";

// Runs the `authorized` callback from auth.config.ts on matched routes.
export const { auth: middleware } = NextAuth(authConfig);

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
