import { assetRouter } from "@/server/routers/asset";
import { sceneRouter } from "@/server/routers/scene";
import { createCallerFactory, createTRPCRouter, publicProcedure } from "@/server/trpc";

export const appRouter = createTRPCRouter({
  health: publicProcedure.query(() => ({ ok: true, time: new Date() })),
  asset: assetRouter,
  scene: sceneRouter,
});

export type AppRouter = typeof appRouter;
export const createCaller = createCallerFactory(appRouter);
