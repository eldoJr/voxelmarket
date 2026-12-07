import { TRPCError } from "@trpc/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ModelViewer } from "@/components/model-viewer-lazy";
import { SiteHeader } from "@/components/site-header";
import { createCaller } from "@/server/routers/_app";
import { createTRPCContext } from "@/server/trpc";

const getAsset = cache(async (id: string) => {
  const caller = createCaller(await createTRPCContext());
  try {
    return await caller.asset.byId({ id });
  } catch (err) {
    if (err instanceof TRPCError && err.code === "NOT_FOUND") return null;
    throw err;
  }
});

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const asset = await getAsset(params.id);
  return { title: asset?.title ?? "Not found" };
}

function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default async function AssetPage({ params }: { params: { id: string } }) {
  const asset = await getAsset(params.id);
  if (!asset) notFound();

  const details = [
    ["Format", asset.fileName?.split(".").pop()?.toUpperCase() ?? "—"],
    ["Size", formatSize(asset.sizeBytes)],
    ["Added", new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(asset.createdAt)],
    ["Status", asset.published ? "Published" : "Draft"],
  ];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-page gap-6 px-4 py-8 lg:grid-cols-[1fr_15rem]">
        <div className="grid-dots hairline relative aspect-[4/3] overflow-hidden rounded-card bg-surface lg:aspect-auto lg:h-[min(70dvh,40rem)]">
          {asset.previewUrl ? (
            <ModelViewer url={asset.previewUrl} />
          ) : (
            <div className="grid h-full place-items-center text-xs text-muted">
              No preview available.
            </div>
          )}
          <span className="pointer-events-none absolute bottom-2 left-2 font-mono text-[0.6875rem] text-muted">
            drag to orbit · scroll to zoom
          </span>
        </div>

        <aside>
          {asset.isOwner && (
            <Link href="/dashboard" className="mb-3 inline-block text-xs text-muted hover:text-foreground">
              ← Your assets
            </Link>
          )}
          <h1 className="text-xl font-medium leading-tight tracking-tight">{asset.title}</h1>
          <p className="mt-1 text-xs text-muted">by {asset.ownerName}</p>
          <p className="mt-4 font-mono text-sm tabular-nums">
            {asset.priceCents === 0 ? "Free" : `$${(asset.priceCents / 100).toFixed(2)}`}
          </p>
          {asset.description && (
            <p className="mt-4 text-sm text-muted">{asset.description}</p>
          )}
          <dl className="hairline mt-6 divide-y divide-line rounded-card text-xs">
            {details.map(([k, v]) => (
              <div key={k} className="flex justify-between px-3 py-2">
                <dt className="text-muted">{k}</dt>
                <dd className="font-mono">{v}</dd>
              </div>
            ))}
          </dl>
          {asset.tags.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-1">
              {asset.tags.map((t) => (
                <li key={t} className="hairline rounded-full px-2 py-0.5 text-xs text-muted">
                  {t}
                </li>
              ))}
            </ul>
          )}
        </aside>
      </main>
    </>
  );
}
