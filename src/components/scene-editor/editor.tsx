"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { visibleObjects, type Vec3 } from "@/lib/crdt/scene-crdt";
import { useTRPC } from "@/trpc/react";
import { ShareButton } from "./share-dialog";
import { useSceneSync, type SyncStatus } from "./use-scene-sync";
import type { Transform, TransformMode } from "./viewport";

const Viewport = dynamic(() => import("./viewport"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center font-mono text-xs text-muted">Loading viewport…</div>
  ),
});

const MODES: { id: TransformMode; label: string; key: string }[] = [
  { id: "translate", label: "Move", key: "W" },
  { id: "rotate", label: "Rotate", key: "E" },
  { id: "scale", label: "Scale", key: "R" },
];

const RAD = Math.PI / 180;
const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

/* ---------- small pieces ---------- */

function StatusDot({ status }: { status: SyncStatus }) {
  const label = status === "live" ? "Live" : status === "connecting" ? "Connecting…" : "Offline · retrying";
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted" role="status">
      <span
        aria-hidden
        className={`size-1.5 rounded-full ${
          status === "live" ? "bg-emerald-500" : status === "connecting" ? "animate-pulse bg-amber-500" : "bg-red-500"
        }`}
      />
      {label}
    </span>
  );
}

function initials(name: string) {
  return name
    .split(/[\s._@-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function Presence({ peers, self }: { peers: { replica: string; name: string; color: string }[]; self: string | null }) {
  const shown = peers.slice(0, 5);
  return (
    <ul className="flex -space-x-1.5" aria-label={`${peers.length} people here`}>
      {shown.map((p) => (
        <li
          key={p.replica}
          title={p.replica === self ? `${p.name} (you)` : p.name}
          className="grid size-6 place-items-center rounded-full text-[0.625rem] font-medium text-white ring-2 ring-background"
          style={{ background: p.color }}
        >
          {initials(p.name)}
        </li>
      ))}
      {peers.length > shown.length && (
        <li className="grid size-6 place-items-center rounded-full bg-surface text-[0.625rem] text-muted ring-2 ring-background">
          +{peers.length - shown.length}
        </li>
      )}
    </ul>
  );
}

function PanelHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="px-3 pb-1 pt-3 text-xs font-medium text-muted">{children}</h2>;
}

/** Number input that shows live values but doesn't fight the user while they type. */
function NumberField({
  label,
  value,
  step,
  decimals = 3,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  step: number;
  decimals?: number;
  disabled: boolean;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) {
      const n = Number(draft);
      if (Number.isFinite(n)) onCommit(n);
    }
    setDraft(null);
  };
  return (
    <label className="hairline flex h-7 min-w-0 items-center rounded-control bg-background focus-within:border-accent">
      <span className="w-5 shrink-0 text-center font-mono text-[0.625rem] text-muted">{label}</span>
      <input
        type="number"
        step={step}
        disabled={disabled}
        value={draft ?? String(round(value, decimals))}
        onFocus={() => setDraft(String(round(value, decimals)))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setDraft(null);
            e.currentTarget.blur();
          }
        }}
        className="w-full min-w-0 bg-transparent pr-1.5 font-mono text-xs tabular-nums outline-none disabled:opacity-60 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
    </label>
  );
}

function Vec3Row({
  label,
  value,
  step,
  disabled,
  scale = 1,
  decimals,
  onCommit,
}: {
  label: string;
  value: Vec3;
  step: number;
  decimals?: number;
  disabled: boolean;
  /** Display multiplier, e.g. radians → degrees. */
  scale?: number;
  onCommit: (v: Vec3) => void;
}) {
  return (
    <fieldset className="px-3 py-1.5">
      <legend className="mb-1 text-xs text-muted">{label}</legend>
      <div className="grid grid-cols-3 gap-1">
        {(["X", "Y", "Z"] as const).map((axis, i) => (
          <NumberField
            key={axis}
            label={axis}
            value={value[i]! * scale}
            step={step}
            decimals={decimals}
            disabled={disabled}
            onCommit={(n) => {
              const next = [...value] as Vec3;
              next[i] = n / scale;
              onCommit(next);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

/* ---------- editor ---------- */

export function SceneEditor({ sceneId, title }: { sceneId: string; title: string }) {
  const trpc = useTRPC();
  const sync = useSceneSync(sceneId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<TransformMode>("translate");

  const objects = useMemo(() => visibleObjects(sync.state), [sync.state]);
  const selected = objects.find((o) => o.id === selectedId) ?? null;

  // Drop the selection if someone else deleted the object.
  useEffect(() => {
    if (selectedId && !selected) setSelectedId(null);
  }, [selectedId, selected]);

  const library = useQuery(trpc.scene.library.queryOptions(undefined, { enabled: sync.canEdit }));

  const assetIds = useMemo(() => [...new Set(objects.map((o) => o.assetId))].sort(), [objects]);
  const urlQuery = useQuery(
    trpc.scene.assetUrls.queryOptions(
      { sceneId, assetIds },
      { enabled: assetIds.length > 0, staleTime: 50 * 60_000, placeholderData: keepPreviousData },
    ),
  );
  // Keep the first signed URL per asset so re-signing never makes three.js reload a model.
  const assetInfo = useRef<Record<string, { url: string; title: string }>>({});
  if (urlQuery.data) assetInfo.current = { ...urlQuery.data, ...assetInfo.current };
  const urls = useMemo(
    () => Object.fromEntries(Object.entries(assetInfo.current).map(([id, a]) => [id, a.url])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [urlQuery.data],
  );
  const titleOf = (assetId: string) =>
    assetInfo.current[assetId]?.title ?? library.data?.find((a) => a.id === assetId)?.title ?? "Model";

  const remoteSelections = useMemo(() => {
    const out: Record<string, string> = {};
    for (const p of sync.peers) if (p.replica !== sync.replica && p.selection) out[p.selection] = p.color;
    return out;
  }, [sync.peers, sync.replica]);

  const { select: sendSelection } = sync;
  const selectObject = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      sendSelection(id);
    },
    [sendSelection],
  );

  const { commit, canEdit } = sync;

  const onTransform = useCallback(
    (id: string, t: Transform, final: boolean) => {
      const f = mode === "translate" ? "position" : mode === "rotate" ? "rotation" : "scale";
      commit([{ id, f, v: t[f] }], { immediate: final });
    },
    [commit, mode],
  );

  const addAsset = (assetId: string) => {
    const id = crypto.randomUUID();
    const jitter = () => round((Math.random() - 0.5) * 2, 2);
    commit(
      [
        { id, f: "assetId", v: assetId },
        { id, f: "position", v: [jitter(), 0, jitter()] },
      ],
      { immediate: true },
    );
    selectObject(id);
  };

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    commit([{ id: selectedId, f: "deleted", v: true }], { immediate: true });
    selectObject(null);
  }, [commit, selectedId, selectObject]);

  // Keyboard: W/E/R modes, Delete removes, Esc deselects. Ignored while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable], dialog")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "w") setMode("translate");
      else if (k === "e") setMode("rotate");
      else if (k === "r") setMode("scale");
      else if ((k === "delete" || k === "backspace") && canEdit) deleteSelected();
      else if (k === "escape") selectObject(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEdit, deleteSelected, selectObject]);

  return (
    <div className="grid h-dvh grid-rows-[2.5rem_1fr] bg-background">
      {/* Toolbar */}
      <header className="flex items-center gap-3 border-b border-line px-3">
        <Link
          href="/dashboard"
          aria-label="Back to dashboard"
          className="grid size-7 place-items-center rounded-control text-muted hover:bg-surface hover:text-foreground"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
            <path d="M10 3 5 8l5 5" />
          </svg>
        </Link>
        <h1 className="min-w-0 truncate text-sm font-medium">{title}</h1>

        <div role="radiogroup" aria-label="Transform tool" className="hairline ml-2 hidden rounded-control p-0.5 sm:flex">
          {MODES.map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={mode === m.id}
              onClick={() => setMode(m.id)}
              title={`${m.label} (${m.key})`}
              className="h-6 rounded-[0.25rem] px-2 text-xs text-muted transition-colors duration-150 hover:text-foreground aria-checked:bg-surface aria-checked:text-foreground"
            >
              {m.label}
              <span className="ml-1.5 font-mono text-[0.625rem] opacity-50">{m.key}</span>
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-3">
          <StatusDot status={sync.status} />
          <Presence peers={sync.peers} self={sync.replica} />
          {sync.role === "OWNER" && <ShareButton sceneId={sceneId} />}
        </div>
      </header>

      <div className="grid min-h-0 md:grid-cols-[15rem_1fr] lg:grid-cols-[15rem_1fr_15rem]">
        {/* Left: library + outline */}
        <aside className="hidden min-h-0 flex-col overflow-y-auto border-r border-line md:flex" aria-label="Scene panel">
          {canEdit && (
            <section>
              <PanelHeading>Add</PanelHeading>
              <ul className="px-1.5 pb-2">
                {library.data?.length === 0 && (
                  <li className="px-1.5 py-1 text-xs text-muted">
                    No models yet.{" "}
                    <Link href="/dashboard" className="underline">
                      Upload one
                    </Link>
                  </li>
                )}
                {library.data?.map((a) => (
                  <li key={a.id}>
                    <button
                      onClick={() => addAsset(a.id)}
                      aria-label={`Add ${a.title} to scene`}
                      className="group flex h-7 w-full items-center gap-2 rounded-control px-1.5 text-left text-sm hover:bg-surface"
                    >
                      <span className="min-w-0 flex-1 truncate">{a.title}</span>
                      <span aria-hidden className="text-xs text-muted opacity-0 group-hover:opacity-100">
                        Add
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="border-t border-line first:border-t-0">
            <PanelHeading>Objects · {objects.length}</PanelHeading>
            <ul className="px-1.5 pb-2">
              {objects.length === 0 && <li className="px-1.5 py-1 text-xs text-muted">The scene is empty.</li>}
              {objects.map((o) => (
                <li key={o.id}>
                  <button
                    onClick={() => selectObject(o.id)}
                    aria-current={o.id === selectedId || undefined}
                    className="flex h-7 w-full items-center gap-2 rounded-control px-1.5 text-left text-sm hover:bg-surface aria-[current]:bg-surface"
                  >
                    <span
                      aria-hidden
                      className="size-1.5 shrink-0 rounded-full"
                      style={{ background: remoteSelections[o.id] ?? (o.id === selectedId ? "var(--accent)" : "var(--line)") }}
                    />
                    <span className="min-w-0 flex-1 truncate">{titleOf(o.assetId)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </aside>

        {/* Viewport */}
        <main className="relative min-h-0 bg-surface">
          <Viewport
            objects={objects}
            urls={urls}
            selectedId={selectedId}
            remoteSelections={remoteSelections}
            mode={mode}
            canEdit={canEdit}
            onSelect={selectObject}
            onTransform={onTransform}
          />
          {sync.status !== "live" && (
            <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
              <span className="hairline rounded-full bg-raised px-3 py-1 text-xs text-muted shadow-overlay">
                {sync.status === "connecting" ? "Joining scene…" : "Connection lost. Editing is paused until it's back."}
              </span>
            </div>
          )}
          {sync.role === "VIEWER" && sync.status === "live" && (
            <span className="pointer-events-none absolute bottom-2 left-2 text-xs text-muted">View only</span>
          )}
        </main>

        {/* Right: inspector */}
        <aside className="hidden min-h-0 overflow-y-auto border-l border-line lg:block" aria-label="Inspector">
          {selected ? (
            <>
              <PanelHeading>{titleOf(selected.assetId)}</PanelHeading>
              <Vec3Row
                label="Position"
                value={selected.position}
                step={0.1}
                disabled={!canEdit}
                onCommit={(v) => commit([{ id: selected.id, f: "position", v }], { immediate: true })}
              />
              <Vec3Row
                label="Rotation °"
                value={selected.rotation}
                step={5}
                decimals={1}
                scale={1 / RAD}
                disabled={!canEdit}
                onCommit={(v) => commit([{ id: selected.id, f: "rotation", v }], { immediate: true })}
              />
              <Vec3Row
                label="Scale"
                value={selected.scale}
                step={0.1}
                disabled={!canEdit}
                onCommit={(v) =>
                  commit([{ id: selected.id, f: "scale", v: v.map((n) => Math.max(0.001, n)) as Vec3 }], {
                    immediate: true,
                  })
                }
              />
              {canEdit && (
                <div className="px-3 py-3">
                  <button
                    onClick={deleteSelected}
                    className="text-xs text-red-600 hover:underline dark:text-red-400"
                  >
                    Delete object
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="px-3 py-3 text-xs text-muted">
              Select an object to edit it. Drag to orbit, scroll to zoom.
            </p>
          )}
          {sync.error && (
            <p role="alert" className="mx-3 mt-2 rounded-control bg-red-500/10 px-2 py-1.5 text-xs text-red-600 dark:text-red-400">
              {sync.error}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
