import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
} from "@/server/trpc";

export const assetRouter = createTRPCRouter({
  /** Published assets, newest first, cursor-paginated. */
  list: publicProcedure
    .input(
      z.object({
        limit: z.number().int().min(1).max(50).default(24),
        cursor: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const items = await ctx.db.asset.findMany({
        where: { published: true },
        orderBy: { createdAt: "desc" },
        take: input.limit + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        select: {
          id: true,
          title: true,
          priceCents: true,
          tags: true,
          owner: { select: { name: true } },
        },
      });
      const nextCursor =
        items.length > input.limit ? items.pop()!.id : undefined;
      return { items, nextCursor };
    }),

  mine: protectedProcedure.query(({ ctx }) =>
    ctx.db.asset.findMany({
      where: {
        OR: [
          { ownerId: ctx.session.user.id },
          { collaborations: { some: { userId: ctx.session.user.id } } },
        ],
      },
      orderBy: { updatedAt: "desc" },
    }),
  ),

  create: protectedProcedure
    .input(
      z.object({
        title: z.string().trim().min(1).max(80),
        description: z.string().max(2000).optional(),
        priceCents: z.number().int().min(0).max(1_000_000).default(0),
        tags: z.array(z.string().trim().min(1).max(24)).max(10).default([]),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.asset.create({
        data: { ...input, ownerId: ctx.session.user.id },
      }),
    ),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const asset = await ctx.db.asset.findUnique({
        where: { id: input.id },
        select: { ownerId: true },
      });
      if (!asset) throw new TRPCError({ code: "NOT_FOUND" });
      const isOwner = asset.ownerId === ctx.session.user.id;
      if (!isOwner && ctx.session.user.role !== "ADMIN")
        throw new TRPCError({ code: "FORBIDDEN" });
      await ctx.db.asset.delete({ where: { id: input.id } });
    }),
});
