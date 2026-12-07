import { TRPCError } from "@trpc/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ModelViewer } from "@/components/model-viewer-lazy";
import { SiteHeader } from "@/components/site-header";
import { buttonClass } from "@/components/ui/button";
import { CATEGORIES, formatCount, LICENSES } from "@/lib/catalog";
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

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const asset = await getAsset(params.id);
  if (!asset) return { title: "Not found" };
  return {
    title: asset.title,
    description: asset.description ?? `Free 3D model by ${asset.ownerName}, ${LICENSES[asset.license].short}.`,
    openGraph: asset.thumbUrl ? { images: [{ url: asset.thumbUrl, width: 800, height: 600 }] } : undefined,
  };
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
  const license = LICENSES[asset.license];

  const details: [string, string][] = [
    ["Format", asset.fileName?.split(".").pop()?.toUpperCase() ?? "—"],
    ["Size", formatSize(asset.sizeBytes)],
    ["Downloads", formatCount(asset.downloads)],
    ["Added", new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(asset.createdAt)],
  ];
  if (asset.category) details.unshift(["Category", CATEGORIES[asset.category]]);
  if (!asset.published) details.push(["Status", "Draft"]);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-page gap-6 px-4 py-8 lg:grid-cols-[1fr_16rem]">
        <div className="grid-dots hairline relative aspect-[4/3] overflow-hidden rounded-card bg-surface lg:aspect-auto lg:h-[min(70dvh,40rem)]">
          {asset.previewUrl ? (
            <ModelViewer url={asset.previewUrl} />
          ) : (
            <div className="grid h-full place-items-center text-xs text-muted">No preview available.</div>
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

          <a
            href={`/api/assets/${asset.id}/download`}
            className={`${buttonClass()} mt-5 w-full`}
            download
          >
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <path d="M8 2v8m0 0 3-3m-3 3L5 7M3 13h10" />
            </svg>
            Download {asset.fileName?.split(".").pop()?.toUpperCase()}
          </a>

          <div className="hairline mt-3 rounded-card p-3">
            <a href={license.url} target="_blank" rel="noopener noreferrer license" className="text-xs font-medium hover:underline">
              {license.name}
            </a>
            <p className="mt-1 text-xs text-muted">{license.summary}</p>
            {asset.license !== "CC0" && (
              <p className="mt-2 font-mono text-[0.6875rem] text-muted">
                Credit: “{asset.title}” by {asset.ownerName}, {license.short}
              </p>
            )}
          </div>

          {asset.description && <p className="mt-4 whitespace-pre-line text-sm text-muted">{asset.description}</p>}

          <dl className="hairline mt-4 divide-y divide-line rounded-card text-xs">
            {details.map(([k, v]) => (
              <div key={k} className="flex justify-between px-3 py-2">
                <dt className="text-muted">{k}</dt>
                <dd className="font-mono">{v}</dd>
              </div>
            ))}
          </dl>

          {asset.tags.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-1" aria-label="Tags">
              {asset.tags.map((t) => (
                <li key={t}>
                  <Link
                    href={`/explore?tag=${encodeURIComponent(t)}`}
                    className="hairline inline-block rounded-full px-2 py-0.5 text-xs text-muted hover:text-foreground"
                  >
                    #{t}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </main>
    </>
  );
}
