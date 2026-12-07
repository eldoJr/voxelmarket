"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/react";

function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const dateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

export function MyAssets() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useQuery(trpc.asset.mine.queryOptions());
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: trpc.asset.mine.queryKey() });
  const update = useMutation(trpc.asset.update.mutationOptions({ onSuccess: invalidate }));
  const remove = useMutation(trpc.asset.delete.mutationOptions({ onSuccess: invalidate }));

  if (isPending)
    return (
      <ul className="hairline divide-y divide-line rounded-card" aria-hidden>
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-11 animate-pulse bg-surface/60" />
        ))}
      </ul>
    );
  if (isError) return <p className="text-xs text-muted">Couldn&apos;t load your assets.</p>;
  if (data.length === 0)
    return <p className="text-xs text-muted">No assets yet. Upload your first model above.</p>;

  return (
    <ul className="hairline divide-y divide-line overflow-hidden rounded-card bg-raised">
      {data.map((a) => {
        const ready = !!a.uploadedAt;
        return (
          <li key={a.id} className="flex items-center gap-3 px-3 py-2">
            <span
              aria-hidden
              className={`size-1.5 shrink-0 rounded-full ${
                a.published ? "bg-accent" : ready ? "bg-muted/60" : "bg-amber-500"
              }`}
            />
            <div className="min-w-0 flex-1">
              {ready ? (
                <Link
                  href={`/assets/${a.id}`}
                  className="block truncate text-sm font-medium hover:underline"
                >
                  {a.title}
                </Link>
              ) : (
                <span className="block truncate text-sm font-medium text-muted">{a.title}</span>
              )}
              <span className="block truncate text-xs text-muted">
                {a.fileName} · {formatSize(a.sizeBytes)} · {dateFmt.format(a.updatedAt)}
              </span>
            </div>
            <span className="hidden text-xs text-muted sm:inline">
              {a.published ? "Published" : ready ? "Draft" : "Incomplete upload"}
            </span>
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
                if (confirm(`Delete “${a.title}”? This removes the file too.`))
                  remove.mutate({ id: a.id });
              }}
            >
              Delete
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
