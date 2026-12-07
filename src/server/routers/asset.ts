import { Category, License, Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { normalizeTags } from "@/lib/catalog";
import {
  MAX_UPLOAD_BYTES,
  MODEL_TYPES,
  modelExt,
  storage,
  thumbStorage,
  thumbUrl,
} from "@/server/storage";
import {
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
  type Context,
} from "@/server/trpc";

const PREVIEW_URL_TTL = 60 * 60; // seconds
export const PAGE_SIZE = 24;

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

/** Splits a free-text query into safe prefix terms: "low pol" → "low:* & pol:*". */
function toPrefixQuery(q: string) {
  const terms = q.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0, 8) ?? [];
  return terms.map((t) => `${t}:*`).join(" & ");
}

export type SearchItem = {
  id: string;
  title: string;
  tags: string[];
  category: Category | null;
  license: License;
  downloads: number;
  ownerName: string;
  thumbUrl: string | null;
};

const searchInput = z.object({
  q: z.string().trim().max(100).default(""),
  category: z.nativeEnum(Category).optional(),
  tags: z.array(z.string().trim().min(1).max(24)).max(5).default([]),
  license: z.nativeEnum(License).optional(),
  sort: z.enum(["relevance", "popular", "newest"]).default("relevance"),
  page: z.number().int().min(1).max(200).default(1),
  limit: z.number().int().min(1).max(PAGE_SIZE).default(PAGE_SIZE),
});
export type SearchInput = z.input<typeof searchInput>;

export const assetRouter = createTRPCRouter({
  /**
   * Public catalog search over published assets.
   * Full-text search uses the trigger-maintained `search` tsvector (GIN-indexed):
   * title outranks tags/category, which outrank description. Terms are prefix
   * matched and checked against both 'simple' and 'english' configs, so "pin"
   * finds "pine" and "trees" finds "tree".
   */
  search: publicProcedure.input(searchInput).query(async ({ ctx, input }) => {
    const tsq = toPrefixQuery(input.q);
    const tags = normalizeTags(input.tags);
    const where: Prisma.Sql[] = [Prisma.sql`a."published" = true`, Prisma.sql`a."uploadedAt" IS NOT NULL`];
    if (tsq)
      where.push(
        Prisma.sql`(a."search" @@ to_tsquery('simple', ${tsq}) OR a."search" @@ to_tsquery('english', ${tsq}))`,
      );
    if (input.category) where.push(Prisma.sql`a."category" = ${input.category}::"Category"`);
    if (input.license) where.push(Prisma.sql`a."license" = ${input.license}::"License"`);
    if (tags.length) where.push(Prisma.sql`a."tags" @> ${tags}::text[]`);
    const whereSql = Prisma.join(where, " AND ");

    const sort = input.sort === "relevance" && !tsq ? "popular" : input.sort;
    const orderSql =
      sort === "relevance"
        ? Prisma.sql`ts_rank(a."search", to_tsquery('simple', ${tsq})) + ts_rank(a."search", to_tsquery('english', ${tsq})) DESC, a."downloads" DESC`
        : sort === "newest"
          ? Prisma.sql`a."createdAt" DESC`
          : Prisma.sql`a."downloads" DESC, a."createdAt" DESC`;

    const offset = (input.page - 1) * input.limit;
    const [rows, countRows] = await Promise.all([
      ctx.db.$queryRaw<
        Array<Omit<SearchItem, "thumbUrl"> & { thumbPath: string | null; updatedAt: Date }>
      >`
        SELECT a."id", a."title", a."tags", a."category", a."license", a."downloads",
               a."thumbPath", a."updatedAt",
               coalesce(u."name", split_part(u."email", '@', 1), 'unknown') AS "ownerName"
        FROM "Asset" a JOIN "User" u ON u."id" = a."ownerId"
        WHERE ${whereSql}
        ORDER BY ${orderSql}, a."id"
        LIMIT ${input.limit} OFFSET ${offset}`,
      ctx.db.$queryRaw<[{ n: number }]>`
        SELECT count(*)::int AS n FROM "Asset" a WHERE ${whereSql}`,
    ]);

    const total = countRows[0]?.n ?? 0;
    return {
      items: rows.map(({ thumbPath, updatedAt, ...r }) => ({
        ...r,
        thumbUrl: thumbUrl(thumbPath, updatedAt),
      })) satisfies SearchItem[],
      total,
      page: input.page,
      pages: Math.max(1, Math.ceil(total / input.limit)),
    };
  }),

  /** Most used tags across published assets, for filter chips. */
  popularTags: publicProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.$queryRaw<Array<{ tag: string; n: number }>>`
      SELECT t AS tag, count(*)::int AS n
      FROM "Asset", unnest("tags") AS t
      WHERE "published" = true AND "uploadedAt" IS NOT NULL
      GROUP BY t ORDER BY n DESC, t LIMIT 16`;
    return rows;
  }),

  mine: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.asset.findMany({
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
        description: true,
        tags: true,
        category: true,
        license: true,
        downloads: true,
        fileName: true,
        sizeBytes: true,
        uploadedAt: true,
        published: true,
        thumbPath: true,
        updatedAt: true,
      },
    });
    return rows.map(({ thumbPath, ...r }) => ({ ...r, thumbUrl: thumbUrl(thumbPath, r.updatedAt) }));
  }),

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
        const { data } = await storage().createSignedUrl(asset.storagePath, PREVIEW_URL_TTL);
        previewUrl = data?.signedUrl ?? null;
      }
      return {
        id: asset.id,
        title: asset.title,
        description: asset.description,
        tags: asset.tags,
        category: asset.category,
        license: asset.license,
        downloads: asset.downloads,
        fileName: asset.fileName,
        sizeBytes: asset.sizeBytes,
        published: asset.published,
        createdAt: asset.createdAt,
        ownerName: asset.owner.name ?? asset.owner.email?.split("@")[0] ?? "unknown",
        isOwner,
        previewUrl,
        thumbUrl: thumbUrl(asset.thumbPath, asset.updatedAt),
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
        throw new TRPCError({ code: "BAD_REQUEST", message: "Only .glb and .gltf files are supported." });

      // Resolve storage first so a misconfiguration fails before any DB write.
      const bucket = storage();

      const title =
        input.title ?? input.fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 80);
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
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Could not prepare the upload." });
      }
      await ctx.db.asset.update({ where: { id: asset.id }, data: { storagePath: path } });
      return { assetId: asset.id, signedUrl: data.signedUrl, contentType: MODEL_TYPES[ext] };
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
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Upload not found in storage." });

      const size = Number(object.metadata?.size ?? 0);
      return ctx.db.asset.update({
        where: { id: asset.id },
        data: { uploadedAt: new Date(), sizeBytes: size || null },
        select: { id: true },
      });
    }),

  /** Signed URL to upload (or replace) the asset's thumbnail image. */
  createThumbUpload: protectedProcedure
    .input(z.object({ id: z.string(), contentType: z.enum(["image/webp", "image/png"]) }))
    .mutation(async ({ ctx, input }) => {
      const { asset } = await editableAsset(ctx, input.id);
      const ext = input.contentType === "image/webp" ? "webp" : "png";
      const path = `${asset.ownerId}/${asset.id}.${ext}`;
      const { data, error } = await thumbStorage().createSignedUploadUrl(path, { upsert: true });
      if (error || !data)
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Could not prepare the thumbnail upload." });
      return { signedUrl: data.signedUrl, path };
    }),

  completeThumbUpload: protectedProcedure
    .input(z.object({ id: z.string(), path: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => {
      const { asset } = await editableAsset(ctx, input.id);
      // Only accept the exact path createThumbUpload would have issued.
      const allowed = [`${asset.ownerId}/${asset.id}.webp`, `${asset.ownerId}/${asset.id}.png`];
      if (!allowed.includes(input.path)) throw new TRPCError({ code: "BAD_REQUEST" });
      const name = input.path.slice(asset.ownerId.length + 1);
      const { data } = await thumbStorage().list(asset.ownerId, { search: name, limit: 1 });
      if (!data?.some((o) => o.name === name))
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Thumbnail not found in storage." });
      if (asset.thumbPath && asset.thumbPath !== input.path) await thumbStorage().remove([asset.thumbPath]);
      await ctx.db.asset.update({ where: { id: asset.id }, data: { thumbPath: input.path } });
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        title: z.string().trim().min(1).max(80).optional(),
        description: z.string().trim().max(2000).nullable().optional(),
        category: z.nativeEnum(Category).nullable().optional(),
        license: z.nativeEnum(License).optional(),
        tags: z.array(z.string().max(40)).max(20).optional(),
        published: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, published, tags, description, ...rest } = input;
      const { asset, isOwner } = await editableAsset(ctx, id);
      if (published !== undefined || input.license !== undefined) {
        // Publishing and licensing are the author's call.
        if (!isOwner && ctx.session.user.role !== "ADMIN") throw new TRPCError({ code: "FORBIDDEN" });
      }
      if (published && !asset.uploadedAt)
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Upload a model before publishing." });
      return ctx.db.asset.update({
        where: { id },
        data: {
          ...rest,
          published,
          description: description === undefined ? undefined : description || null,
          tags: tags ? normalizeTags(tags) : undefined,
        },
        select: { id: true, published: true },
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const asset = await ctx.db.asset.findUnique({
        where: { id: input.id },
        select: { ownerId: true, storagePath: true, thumbPath: true },
      });
      if (!asset) throw new TRPCError({ code: "NOT_FOUND" });
      const isOwner = asset.ownerId === ctx.session.user.id;
      if (!isOwner && ctx.session.user.role !== "ADMIN") throw new TRPCError({ code: "FORBIDDEN" });
      if (asset.storagePath) await storage().remove([asset.storagePath]);
      if (asset.thumbPath) await thumbStorage().remove([asset.thumbPath]);
      await ctx.db.asset.delete({ where: { id: input.id } });
    }),
});
