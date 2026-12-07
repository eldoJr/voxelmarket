import { randomInt } from "node:crypto";
import { PrismaAdapter } from "@auth/prisma-adapter";
import type { Role } from "@prisma/client";
import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import authConfig from "@/auth.config";
import { db } from "@/server/db";

declare module "next-auth" {
  interface Session {
    user: { id: string; role: Role } & import("next-auth").DefaultSession["user"];
  }
}
declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(db),
  // JWT sessions keep middleware edge-compatible (no DB call per request).
  session: { strategy: "jwt" },
  providers: [
    Resend({
      from: process.env.AUTH_EMAIL_FROM,
      // 6-digit one-time code instead of a link, so mail scanners can't consume it.
      maxAge: 10 * 60,
      generateVerificationToken: () =>
        randomInt(0, 1_000_000).toString().padStart(6, "0"),
      async sendVerificationRequest({ identifier, token, provider }) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${provider.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: provider.from,
            to: identifier,
            subject: `${token} is your VoxelMarket code`,
            text: `Your VoxelMarket sign-in code is ${token}\n\nIt expires in 10 minutes. If you didn't request it, ignore this email.`,
            html: `<div style="font-family:system-ui,sans-serif;font-size:14px;color:#111"><p>Your sign-in code:</p><p style="font-size:24px;letter-spacing:6px;font-weight:500;margin:8px 0">${token}</p><p style="color:#666">It expires in 10 minutes. If you didn't request it, ignore this email.</p></div>`,
          }),
        });
        if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user?.id) {
        token.id = user.id;
        const row = await db.user.findUnique({
          where: { id: user.id },
          select: { role: true },
        });
        token.role = row?.role ?? "USER";
      }
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id;
      if (token.role) session.user.role = token.role;
      return session;
    },
  },
});
