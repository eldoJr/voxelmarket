import { TRPCError } from "@trpc/server";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { SceneEditor } from "@/components/scene-editor/editor";
import { createCaller } from "@/server/routers/_app";
import { createTRPCContext } from "@/server/trpc";

const getScene = cache(async (id: string) => {
  const caller = createCaller(await createTRPCContext());
  try {
    return await caller.scene.byId({ id });
  } catch (err) {
    if (err instanceof TRPCError && err.code === "NOT_FOUND") return null;
    throw err;
  }
});

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const session = await auth();
  if (!session?.user) return { title: "Scene" };
  return { title: (await getScene(params.id))?.title ?? "Not found" };
}

export default async function ScenePage({ params }: { params: { id: string } }) {
  const session = await auth();
  if (!session?.user) redirect(`/login?callbackUrl=/scenes/${params.id}`);
  const scene = await getScene(params.id);
  if (!scene) notFound();
  return <SceneEditor sceneId={scene.id} title={scene.title} />;
}
