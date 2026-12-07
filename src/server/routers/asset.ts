import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
  type Context,
} from "@/server/trpc";
import {
  MAX_UPLOAD_BYTES,
  MODEL_TYPES,
  modelExt,
  storage,
} from "@/server/storage";

const PREVIEW_URL_TTL = 60 * 60; // seconds

/** Loads an asset and checks the caller may edit it (owner, collaborator editor, or admin). */
async function editableAsset(ctx: Context, id: string) {
  const userId = ctx.session?.user.id;
  const asset = await ctx.db.asset.findUnique({
    where: { id },
    include: { collaborations: { where: { userId: userId ?? "" } } },
  });
  if (!asset) throw new TRPCError({ code: "NOT_FOUND" });
  const isOwner = asset.ownerId === userId;
  const isEditor = asset.collaborations.some((c) => c.role !== "VIEWER");
  if (!isOwner && !isEditor && ctx.session?.user.role !== "ADMIN")
    throw new TRPCError({ code: "FORBIDDEN" });
  return { asset, isOwner };
}

export const assetRouter = createTRPCRouter({
  /** Published, uploaded assets, newest first, cursor-paginated. */
  list: publicProcedure
    .input(
      z.object({
        limit: z.number().int().min(1).max(50).default(24),
        cursor: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const items = await ctx.db.asset.findMany({
        where: { published: true, uploadedAt: { not: null } },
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
      select: {
        id: true,
        title: true,
        fileName: true,
        sizeBytes: true,
        uploadedAt: true,
        published: true,
        updatedAt: true,
      },
    }),
  ),

  /**
   * Asset detail plus a short-lived signed URL for the 3D preview.
   * Unpublished assets are visible only to the owner, collaborators and admins.
   */
  byId: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const userId = ctx.session?.user.id;
      const asset = await ctx.db.asset.findUnique({
        where: { id: input.id },
        include: {
          owner: { select: { name: true, email: true } },
          collaborations: { where: { userId: userId ?? "" } },
        },
      });
      if (!asset) throw new TRPCError({ code: "NOT_FOUND" });
      const isOwner = asset.ownerId === userId;
      const canSee =
        asset.published ||
        isOwner ||
        asset.collaborations.length > 0 ||
        ctx.session?.user.role === "ADMIN";
      if (!canSee) throw new TRPCError({ code: "NOT_FOUND" });

      let previewUrl: string | null = null;
      if (asset.storagePath && asset.uploadedAt) {
        const { data } = await storage().createSignedUrl(
          asset.storagePath,
          PREVIEW_URL_TTL,
        );
        previewUrl = data?.signedUrl ?? null;
      }
      return {
        id: asset.id,
        title: asset.title,
        description: asset.description,
        priceCents: asset.priceCents,
        tags: asset.tags,
        fileName: asset.fileName,
        sizeBytes: asset.sizeBytes,
        published: asset.published,
        createdAt: asset.createdAt,
        ownerName: asset.owner.name ?? asset.owner.email?.split("@")[0] ?? "unknown",
        isOwner,
        previewUrl,
      };
    }),

  /**
   * Step 1 of upload: creates a draft asset and returns a signed URL the browser
   * PUTs the file to directly (bypassing our server).
   */
  createUpload: protectedProcedure
    .input(
      z.object({
        fileName: z.string().trim().min(1).max(200),
        sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
        title: z.string().trim().min(1).max(80).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const ext = modelExt(input.fileName);
      if (!ext)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only .glb and .gltf files are supported.",
        });

      // Resolve storage first so a misconfiguration fails before any DB write.
      const bucket = storage();

      const title =
        input.title ??
        input.fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 80);
      const asset = await ctx.db.asset.create({
        data: { title, fileName: input.fileName, ownerId: ctx.session.user.id },
      });

      // Path is server-generated; the user's file name never becomes part of it.
      const path = `${ctx.session.user.id}/${asset.id}/model.${ext}`;
      const { data, error } = await bucket
        .createSignedUploadUrl(path)
        .catch((e: unknown) => ({ data: null, error: e }));
      if (error || !data) {
        await ctx.db.asset.delete({ where: { id: asset.id } });
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Could not prepare the upload.",
        });
      }
      await ctx.db.asset.update({
        where: { id: asset.id },
        data: { storagePath: path },
      });
      return {
        assetId: asset.id,
        signedUrl: data.signedUrl,
        contentType: MODEL_TYPES[ext],
      };
    }),

  /** Step 2 of upload: confirms the object exists in storage and records its size. */
  completeUpload: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { asset } = await editableAsset(ctx, input.id);
      if (!asset.storagePath) throw new TRPCError({ code: "BAD_REQUEST" });

      const folder = asset.storagePath.slice(0, asset.storagePath.lastIndexOf("/"));
      const name = asset.storagePath.slice(folder.length + 1);
      const { data } = await storage().list(folder, { search: name, limit: 1 });
      const object = data?.find((o) => o.name === name);
      if (!object)
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Upload not found in storage.",
        });

      const size = Number(object.metadata?.size ?? 0);
      return ctx.db.asset.update({
        where: { id: asset.id },
        data: { uploadedAt: new Date(), sizeBytes: size || null },
        select: { id: true },
      });
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        title: z.string().trim().min(1).max(80).optional(),
        description: z.string().max(2000).optional(),
        priceCents: z.number().int().min(0).max(1_000_000).optional(),
        tags: z.array(z.string().trim().min(1).max(24)).max(10).optional(),
        published: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, published, ...rest } = input;
      const { asset, isOwner } = await editableAsset(ctx, id);
      if (published !== undefined) {
        if (!isOwner && ctx.session.user.role !== "ADMIN")
          throw new TRPCError({ code: "FORBIDDEN" });
        if (published && !asset.uploadedAt)
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Upload a model before publishing.",
          });
      }
      return ctx.db.asset.update({
        where: { id },
        data: { ...rest, published },
        select: { id: true, published: true },
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const asset = await ctx.db.asset.findUnique({
        where: { id: input.id },
        select: { ownerId: true, storagePath: true },
      });
      if (!asset) throw new TRPCError({ code: "NOT_FOUND" });
      const isOwner = asset.ownerId === ctx.session.user.id;
      if (!isOwner && ctx.session.user.role !== "ADMIN")
        throw new TRPCError({ code: "FORBIDDEN" });
      if (asset.storagePath) await storage().remove([asset.storagePath]);
      await ctx.db.asset.delete({ where: { id: input.id } });
    }),
});
