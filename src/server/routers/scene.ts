import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { signTicket } from "@/lib/ws-ticket";
import { storage } from "@/server/storage";
import { createTRPCRouter, protectedProcedure, type Context } from "@/server/trpc";

const URL_TTL = 60 * 60; // seconds

async function membership(ctx: Context, sceneId: string) {
  const userId = ctx.session?.user.id;
  if (!userId) throw new TRPCError({ code: "UNAUTHORIZED" });
  const member = await ctx.db.sceneMember.findUnique({
    where: { sceneId_userId: { sceneId, userId } },
  });
  // NOT_FOUND rather than FORBIDDEN so scene ids can't be probed.
  if (!member) throw new TRPCError({ code: "NOT_FOUND" });
  return member;
}

export const sceneRouter = createTRPCRouter({
  mine: protectedProcedure.query(({ ctx }) =>
    ctx.db.scene.findMany({
      where: { members: { some: { userId: ctx.session.user.id } } },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        updatedAt: true,
        ownerId: true,
        _count: { select: { members: true } },
      },
    }),
  ),

  create: protectedProcedure
    .input(z.object({ title: z.string().trim().min(1).max(80) }))
    .mutation(({ ctx, input }) =>
      ctx.db.scene.create({
        data: {
          title: input.title,
          ownerId: ctx.session.user.id,
          members: { create: { userId: ctx.session.user.id, role: "OWNER" } },
        },
        select: { id: true },
      }),
    ),

  byId: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const me = await membership(ctx, input.id);
      const scene = await ctx.db.scene.findUniqueOrThrow({
        where: { id: input.id },
        select: {
          id: true,
          title: true,
          ownerId: true,
          members: {
            orderBy: { addedAt: "asc" },
            select: {
              role: true,
              user: { select: { id: true, name: true, email: true } },
            },
          },
        },
      });
      return { ...scene, myRole: me.role };
    }),

  /** Owner only. Invites by email; the user gets access when they sign in with that email. */
  addMember: protectedProcedure
    .input(
      z.object({
        sceneId: z.string(),
        email: z.string().trim().toLowerCase().email().max(200),
        role: z.enum(["EDITOR", "VIEWER"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const me = await membership(ctx, input.sceneId);
      if (me.role !== "OWNER") throw new TRPCError({ code: "FORBIDDEN" });
      const user = await ctx.db.user.upsert({
        where: { email: input.email },
        create: { email: input.email },
        update: {},
        select: { id: true },
      });
      if (user.id === ctx.session.user.id)
        throw new TRPCError({ code: "BAD_REQUEST", message: "You already own this scene." });
      await ctx.db.sceneMember.upsert({
        where: { sceneId_userId: { sceneId: input.sceneId, userId: user.id } },
        create: { sceneId: input.sceneId, userId: user.id, role: input.role },
        update: { role: input.role },
      });
    }),

  removeMember: protectedProcedure
    .input(z.object({ sceneId: z.string(), userId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const me = await membership(ctx, input.sceneId);
      const leavingSelf = input.userId === ctx.session.user.id;
      if (me.role !== "OWNER" && !leavingSelf) throw new TRPCError({ code: "FORBIDDEN" });
      if (me.role === "OWNER" && leavingSelf)
        throw new TRPCError({ code: "BAD_REQUEST", message: "The owner can't leave. Delete the scene instead." });
      await ctx.db.sceneMember.deleteMany({
        where: { sceneId: input.sceneId, userId: input.userId },
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const me = await membership(ctx, input.id);
      if (me.role !== "OWNER") throw new TRPCError({ code: "FORBIDDEN" });
      await ctx.db.scene.delete({ where: { id: input.id } });
    }),

  /** 60-second ticket the browser hands to the WebSocket server to prove who it is. */
  wsTicket: protectedProcedure
    .input(z.object({ sceneId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await membership(ctx, input.sceneId);
      const { id, name, email } = ctx.session.user;
      return {
        ticket: await signTicket({
          userId: id,
          name: name ?? email?.split("@")[0] ?? "Someone",
        }),
      };
    }),

  /**
   * Signed preview URLs for assets placed in a scene.
   * Allowed: published assets, or assets owned by any member of the scene
   * (so a collaborator can see a teammate's draft once it's placed).
   */
  assetUrls: protectedProcedure
    .input(z.object({ sceneId: z.string(), assetIds: z.array(z.string()).max(200) }))
    .query(async ({ ctx, input }) => {
      await membership(ctx, input.sceneId);
      if (input.assetIds.length === 0) return {} as Record<string, { url: string; title: string }>;
      const memberIds = (
        await ctx.db.sceneMember.findMany({
          where: { sceneId: input.sceneId },
          select: { userId: true },
        })
      ).map((m) => m.userId);
      const assets = await ctx.db.asset.findMany({
        where: {
          id: { in: input.assetIds },
          uploadedAt: { not: null },
          storagePath: { not: null },
          OR: [{ published: true }, { ownerId: { in: memberIds } }],
        },
        select: { id: true, title: true, storagePath: true },
      });
      const result: Record<string, { url: string; title: string }> = {};
      if (assets.length === 0) return result;
      const { data } = await storage().createSignedUrls(
        assets.map((a) => a.storagePath!),
        URL_TTL,
      );
      assets.forEach((a, i) => {
        const url = data?.[i]?.signedUrl;
        if (url) result[a.id] = { url, title: a.title };
      });
      return result;
    }),

  /** Assets the user can place: their own uploads plus published ones. */
  library: protectedProcedure.query(({ ctx }) =>
    ctx.db.asset.findMany({
      where: {
        uploadedAt: { not: null },
        OR: [{ ownerId: ctx.session.user.id }, { published: true }],
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: { id: true, title: true, ownerId: true, published: true },
    }),
  ),
});
