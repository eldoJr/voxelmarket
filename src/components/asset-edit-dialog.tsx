"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CATEGORIES, CATEGORY_KEYS, LICENSE_KEYS, LICENSES, type CategoryKey, type LicenseKey } from "@/lib/catalog";
import { useTRPC } from "@/trpc/react";

export type EditableAsset = {
  id: string;
  title: string;
  description: string | null;
  tags: string[];
  category: CategoryKey | null;
  license: LicenseKey;
};

const field = "hairline w-full rounded-control bg-background px-3 text-sm placeholder:text-muted/70";

/** Edit title, description, category, tags and license. Native <dialog> handles focus and Esc. */
export function AssetEditButton({ asset }: { asset: EditableAsset }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const [form, setForm] = useState(() => ({ ...asset, tagsText: asset.tags.join(", ") }));

  const update = useMutation(
    trpc.asset.update.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: trpc.asset.mine.queryKey() });
        dialogRef.current?.close();
      },
    }),
  );

  function open() {
    setForm({ ...asset, tagsText: asset.tags.join(", ") });
    update.reset();
    dialogRef.current?.showModal();
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={open} aria-label={`Edit ${asset.title}`}>
        Edit
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={`${uid}-title`}
        className="hairline w-[min(26.25rem,calc(100vw-2rem))] rounded-card bg-raised p-0 text-foreground shadow-overlay backdrop:bg-black/30 backdrop:backdrop-blur-[2px]"
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current.close();
        }}
      >
        <form
          className="space-y-4 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            update.mutate({
              id: asset.id,
              title: form.title,
              description: form.description ?? "",
              category: form.category,
              license: form.license,
              tags: form.tagsText.split(","),
            });
          }}
        >
          <h2 id={`${uid}-title`} className="text-base font-medium">
            Edit details
          </h2>

          <div className="space-y-1">
            <label htmlFor={`${uid}-name`} className="text-xs font-medium">
              Title <span aria-hidden>*</span>
            </label>
            <input
              id={`${uid}-name`}
              name="title"
              required
              maxLength={80}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={`${field} h-8`}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${uid}-desc`} className="text-xs font-medium">
              Description
            </label>
            <textarea
              id={`${uid}-desc`}
              name="description"
              rows={3}
              maxLength={2000}
              value={form.description ?? ""}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={`${field} resize-y py-2`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${uid}-cat`} className="text-xs font-medium">
                Category
              </label>
              <select
                id={`${uid}-cat`}
                name="category"
                value={form.category ?? ""}
                onChange={(e) => setForm({ ...form, category: (e.target.value || null) as CategoryKey | null })}
                className={`${field} h-8 px-2`}
              >
                <option value="">None</option>
                {CATEGORY_KEYS.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORIES[c]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor={`${uid}-tags`} className="text-xs font-medium">
                Tags
              </label>
              <input
                id={`${uid}-tags`}
                name="tags"
                value={form.tagsText}
                onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                placeholder="low-poly, forest"
                aria-describedby={`${uid}-tags-help`}
                autoCapitalize="none"
                className={`${field} h-8`}
              />
            </div>
          </div>
          <p id={`${uid}-tags-help`} className="-mt-2 text-xs text-muted">
            Comma separated, up to 10.
          </p>

          <fieldset className="space-y-1">
            <legend className="mb-1 text-xs font-medium">License</legend>
            {LICENSE_KEYS.map((l) => (
              <div key={l} className="flex items-start gap-2">
                <input
                  type="radio"
                  id={`${uid}-lic-${l}`}
                  name="license"
                  value={l}
                  checked={form.license === l}
                  onChange={() => setForm({ ...form, license: l })}
                  className="mt-0.5"
                />
                <label htmlFor={`${uid}-lic-${l}`} className="text-xs">
                  <span className="font-medium">{LICENSES[l].name}</span>
                  <span className="block text-muted">{LICENSES[l].summary}</span>
                </label>
              </div>
            ))}
          </fieldset>

          {update.error && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {update.error.message}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => dialogRef.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
