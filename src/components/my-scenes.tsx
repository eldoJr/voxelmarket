"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/react";

const dateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

export function MyScenes({ userId }: { userId: string }) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const { data, isPending } = useQuery(trpc.scene.mine.queryOptions());
  const create = useMutation(
    trpc.scene.create.mutationOptions({ onSuccess: ({ id }) => router.push(`/scenes/${id}`) }),
  );
  const remove = useMutation(
    trpc.scene.delete.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: trpc.scene.mine.queryKey() }),
    }),
  );

  return (
    <div>
      <form
        className="mb-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ title: title.trim() || "Untitled scene" });
        }}
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Untitled scene"
          aria-label="New scene title"
          maxLength={80}
          className="hairline h-8 w-full max-w-xs rounded-control bg-raised px-3 text-sm placeholder:text-muted/70"
        />
        <Button disabled={create.isPending}>New scene</Button>
      </form>

      {isPending ? (
        <div className="hairline h-11 animate-pulse rounded-card bg-surface/60" aria-hidden />
      ) : !data?.length ? (
        <p className="text-xs text-muted">No scenes yet. Create one, add models and invite your team.</p>
      ) : (
        <ul className="hairline divide-y divide-line overflow-hidden rounded-card bg-raised">
          {data.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <Link href={`/scenes/${s.id}`} className="block truncate text-sm font-medium hover:underline">
                  {s.title}
                </Link>
                <span className="block text-xs text-muted">
                  {s._count.members} {s._count.members === 1 ? "member" : "members"} · {dateFmt.format(s.updatedAt)}
                  {s.ownerId !== userId && " · shared with you"}
                </span>
              </div>
              {s.ownerId === userId && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (confirm(`Delete “${s.title}”? Everyone loses access.`)) remove.mutate({ id: s.id });
                  }}
                >
                  Delete
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
