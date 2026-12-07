"use client";

import dynamic from "next/dynamic";

/** three.js is large and browser-only, so load the viewer on the client, on demand. */
export const ModelViewer = dynamic(() => import("@/components/model-viewer"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center">
      <span className="font-mono text-xs text-muted">Loading viewer…</span>
    </div>
  ),
});
