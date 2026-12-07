"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/react";

/** Owner-only: invite by email and manage members. Uses the native <dialog> for focus trapping and Esc. */
export function ShareButton({ sceneId }: { sceneId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"EDITOR" | "VIEWER">("EDITOR");

  const scene = useQuery(trpc.scene.byId.queryOptions({ id: sceneId }));
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.scene.byId.queryKey({ id: sceneId }) });
  const add = useMutation(
    trpc.scene.addMember.mutationOptions({
      onSuccess: () => {
        setEmail("");
        void refresh();
      },
    }),
  );
  const remove = useMutation(trpc.scene.removeMember.mutationOptions({ onSuccess: refresh }));

  return (
    <>
      <Button size="sm" onClick={() => dialogRef.current?.showModal()}>
        Share
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby="share-title"
        className="hairline w-[min(26.25rem,calc(100vw-2rem))] rounded-card bg-raised p-0 text-foreground shadow-overlay backdrop:bg-black/30 backdrop:backdrop-blur-[2px]"
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current.close();
        }}
      >
        <div className="p-4">
          <div className="flex items-center justify-between">
            <h2 id="share-title" className="text-base font-medium">
              Share scene
            </h2>
            <button
              onClick={() => dialogRef.current?.close()}
              className="grid size-7 place-items-center rounded-control text-muted hover:bg-surface hover:text-foreground"
              aria-label="Close"
            >
              <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
          <p className="mt-1 text-xs text-muted">
            Invitees get access when they sign in with this email.
          </p>

          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate({ sceneId, email, role });
            }}
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@studio.com"
              aria-label="Email"
              className="hairline h-8 min-w-0 flex-1 rounded-control bg-background px-3 text-sm placeholder:text-muted/70"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "EDITOR" | "VIEWER")}
              aria-label="Role"
              className="hairline h-8 rounded-control bg-background px-2 text-sm"
            >
              <option value="EDITOR">Can edit</option>
              <option value="VIEWER">Can view</option>
            </select>
            <Button disabled={add.isPending}>Invite</Button>
          </form>
          {add.error && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{add.error.message}</p>}

          <ul className="mt-4 divide-y divide-line">
            {scene.data?.members.map((m) => (
              <li key={m.user.id} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1 truncate text-sm">
                  {m.user.name ?? m.user.email}
                  {m.user.name && <span className="ml-1 text-xs text-muted">{m.user.email}</span>}
                </span>
                <span className="text-xs text-muted">
                  {m.role === "OWNER" ? "Owner" : m.role === "EDITOR" ? "Can edit" : "Can view"}
                </span>
                {m.role !== "OWNER" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate({ sceneId, userId: m.user.id })}
                    aria-label={`Remove ${m.user.email}`}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
