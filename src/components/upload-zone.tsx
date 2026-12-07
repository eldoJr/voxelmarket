"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTRPC } from "@/trpc/react";

const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPT = ".glb,.gltf";

type State =
  | { kind: "idle" }
  | { kind: "uploading"; name: string; progress: number | null }
  | { kind: "done"; name: string }
  | { kind: "error"; message: string };

/** PUT the file to the signed URL with XHR, which (unlike fetch) reports upload progress. */
function putWithProgress(
  url: string,
  file: File,
  contentType: string,
  onProgress: (fraction: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", contentType);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Storage rejected the file (${xhr.status}).`));
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(file);
  });
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function UploadZone() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);

  const createUpload = useMutation(trpc.asset.createUpload.mutationOptions());
  const completeUpload = useMutation(trpc.asset.completeUpload.mutationOptions());
  const createThumb = useMutation(trpc.asset.createThumbUpload.mutationOptions());
  const completeThumb = useMutation(trpc.asset.completeThumbUpload.mutationOptions());

  /** Best effort: a missing thumbnail never fails the upload. */
  async function makeThumbnail(assetId: string, file: File) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const { renderThumbnail, uploadThumbnail } = await import("@/lib/thumbnail");
      const blob = await renderThumbnail(objectUrl);
      await uploadThumbnail(blob, {
        create: (contentType) => createThumb.mutateAsync({ id: assetId, contentType }),
        complete: (path) => completeThumb.mutateAsync({ id: assetId, path }),
      });
    } catch (err) {
      console.warn("Thumbnail skipped:", err);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function handleFile(file: File) {
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "glb" && ext !== "gltf")
      return setState({ kind: "error", message: "Use a .glb or .gltf file." });
    if (file.size > MAX_BYTES)
      return setState({
        kind: "error",
        message: `That file is ${formatSize(file.size)}. The limit is 50 MB.`,
      });

    setState({ kind: "uploading", name: file.name, progress: null });
    try {
      const { assetId, signedUrl, contentType } = await createUpload.mutateAsync({
        fileName: file.name,
        sizeBytes: file.size,
      });
      await putWithProgress(signedUrl, file, contentType, (p) =>
        setState({ kind: "uploading", name: file.name, progress: p }),
      );
      await completeUpload.mutateAsync({ id: assetId });
      setState({ kind: "uploading", name: file.name, progress: null });
      await makeThumbnail(assetId, file);
      await queryClient.invalidateQueries({ queryKey: trpc.asset.mine.queryKey() });
      setState({ kind: "done", name: file.name });
    } catch (err) {
      setState({
        kind: "error",
        message: err instanceof Error ? err.message : "Upload failed.",
      });
    }
  }

  const busy = state.kind === "uploading";

  return (
    <div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file && !busy) void handleFile(file);
        }}
        data-dragging={dragging || undefined}
        data-busy={busy || undefined}
        className="grid-dots group flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line bg-surface px-4 py-8 text-center transition-colors duration-150 ease-out hover:border-muted/60 focus-within:border-accent data-[dragging]:border-accent data-[dragging]:bg-accent/5 data-[busy]:cursor-progress"
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-5 text-muted transition-transform duration-150 group-data-[dragging]:-translate-y-0.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        <span className="text-sm font-medium">
          {dragging ? "Drop to upload" : "Drop a model or click to browse"}
        </span>
        <span className="text-xs text-muted">
          GLB or self-contained GLTF, up to 50 MB
        </span>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = "";
          }}
        />
      </label>

      <div className="mt-2 min-h-5" role="status" aria-live="polite">
        {state.kind === "uploading" && (
          <div className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate text-xs text-muted">
              {state.name}
            </span>
            <progress
              className="vm-progress w-40"
              aria-label={`Uploading ${state.name}`}
              max={1}
              {...(state.progress !== null ? { value: state.progress } : {})}
            />
            <span className="w-9 text-right font-mono text-xs tabular-nums text-muted">
              {state.progress !== null ? `${Math.round(state.progress * 100)}%` : ""}
            </span>
          </div>
        )}
        {state.kind === "done" && (
          <p className="text-xs text-muted">Uploaded {state.name}.</p>
        )}
        {state.kind === "error" && (
          <p className="text-xs text-red-600 dark:text-red-400">{state.message}</p>
        )}
      </div>
    </div>
  );
}
