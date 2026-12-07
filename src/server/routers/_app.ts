import { assetRouter } from "@/server/routers/asset";
import { createCallerFactory, createTRPCRouter, publicProcedure } from "@/server/trpc";

export const appRouter = createTRPCRouter({
  health: publicProcedure.query(() => ({ ok: true, time: new Date() })),
  asset: assetRouter,
});

export type AppRouter = typeof appRouter;
export const createCaller = createCallerFactory(appRouter);
