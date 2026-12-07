"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { AssetEditButton } from "@/components/asset-edit-dialog";
import { Button } from "@/components/ui/button";
import { formatCount, LICENSES } from "@/lib/catalog";
import { useTRPC, useTRPCClient } from "@/trpc/react";

function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const dateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

export function MyAssets() {
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useQuery(trpc.asset.mine.queryOptions());
  const invalidate = () => queryClient.invalidateQueries({ queryKey: trpc.asset.mine.queryKey() });
  const update = useMutation(trpc.asset.update.mutationOptions({ onSuccess: invalidate }));
  const remove = useMutation(trpc.asset.delete.mutationOptions({ onSuccess: invalidate }));
  const [thumbBusy, setThumbBusy] = useState<string | null>(null);
  const [thumbError, setThumbError] = useState<string | null>(null);

  /** For assets uploaded before thumbnails existed, or to re-render one. */
  async function makeThumbnail(id: string) {
    setThumbBusy(id);
    setThumbError(null);
    try {
      const { previewUrl } = await client.asset.byId.query({ id });
      if (!previewUrl) throw new Error("No model file to render.");
      const { renderThumbnail, uploadThumbnail } = await import("@/lib/thumbnail");
      const blob = await renderThumbnail(previewUrl);
      await uploadThumbnail(blob, {
        create: (contentType) => client.asset.createThumbUpload.mutate({ id, contentType }),
        complete: (path) => client.asset.completeThumbUpload.mutate({ id, path }),
      });
      await invalidate();
    } catch (err) {
      setThumbError(err instanceof Error ? err.message : "Couldn't render a thumbnail.");
    } finally {
      setThumbBusy(null);
    }
  }

  const missingThumbs = data?.filter((a) => a.uploadedAt && !a.thumbUrl) ?? [];

  /** One at a time: each render needs its own WebGL context. */
  async function makeAllThumbnails() {
    for (const a of missingThumbs) await makeThumbnail(a.id);
  }

  if (isPending)
    return (
      <ul className="hairline divide-y divide-line rounded-card" aria-hidden>
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-14 animate-pulse bg-surface/60" />
        ))}
      </ul>
    );
  if (isError) return <p className="text-xs text-muted">Couldn&apos;t load your assets.</p>;
  if (data.length === 0) return <p className="text-xs text-muted">No assets yet. Upload your first model above.</p>;

  return (
    <>
      {missingThumbs.length > 1 && (
        <div className="mb-2 flex items-center justify-between gap-3 text-xs text-muted">
          <span>{missingThumbs.length} models have no thumbnail.</span>
          <Button size="sm" variant="secondary" disabled={thumbBusy !== null} onClick={makeAllThumbnails}>
            {thumbBusy ? "Rendering…" : "Make missing thumbnails"}
          </Button>
        </div>
      )}
      {thumbError && (
        <p role="alert" className="mb-2 text-xs text-red-600 dark:text-red-400">
          {thumbError}
        </p>
      )}
      <ul className="hairline divide-y divide-line overflow-hidden rounded-card bg-raised">
        {data.map((a) => {
          const ready = !!a.uploadedAt;
          return (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2">
              <div className="grid-dots relative size-10 shrink-0 overflow-hidden rounded-control bg-surface">
                {a.thumbUrl ? (
                  <Image src={a.thumbUrl} alt="" fill sizes="40px" className="object-contain p-0.5" />
                ) : ready ? (
                  <button
                    onClick={() => makeThumbnail(a.id)}
                    disabled={thumbBusy !== null}
                    title="Make thumbnail"
                    aria-label={`Make thumbnail for ${a.title}`}
                    className="grid size-full place-items-center text-muted hover:text-foreground disabled:opacity-50"
                  >
                    {thumbBusy === a.id ? (
                      <span aria-hidden className="size-3 animate-spin rounded-full border border-muted/40 border-t-accent" />
                    ) : (
                      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                        <rect x="2" y="3.5" width="12" height="9" rx="1.5" />
                        <circle cx="8" cy="8" r="2" />
                      </svg>
                    )}
                  </button>
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                {ready ? (
                  <Link href={`/assets/${a.id}`} className="block truncate text-sm font-medium hover:underline">
                    {a.title}
                  </Link>
                ) : (
                  <span className="block truncate text-sm font-medium text-muted">{a.title}</span>
                )}
                <span className="block truncate text-xs text-muted">
                  {LICENSES[a.license].short} · {formatSize(a.sizeBytes)} · ↓ {formatCount(a.downloads)} ·{" "}
                  {dateFmt.format(a.updatedAt)}
                </span>
              </div>
              <span className="hidden items-center gap-1.5 text-xs text-muted sm:flex">
                <span
                  aria-hidden
                  className={`size-1.5 rounded-full ${a.published ? "bg-accent" : ready ? "bg-muted/60" : "bg-amber-500"}`}
                />
                {a.published ? "Published" : ready ? "Draft" : "Incomplete upload"}
              </span>
              {ready && <AssetEditButton asset={a} />}
              {ready && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={update.isPending}
                  onClick={() => update.mutate({ id: a.id, published: !a.published })}
                >
                  {a.published ? "Unpublish" : "Publish"}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Delete ${a.title}`}
                disabled={remove.isPending}
                onClick={() => {
                  if (confirm(`Delete “${a.title}”? This removes the file too.`)) remove.mutate({ id: a.id });
                }}
              >
                Delete
              </Button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
