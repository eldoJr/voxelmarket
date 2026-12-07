import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const ASSET_BUCKET = process.env.SUPABASE_ASSET_BUCKET ?? "assets";
export const THUMB_BUCKET = process.env.SUPABASE_THUMB_BUCKET ?? "thumbnails";
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const MODEL_TYPES = {
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
} as const;
export type ModelExt = keyof typeof MODEL_TYPES;

let client: SupabaseClient | undefined;

/**
 * Server-only Supabase client using the service role key.
 * Never import this from client components: the key bypasses all storage policies.
 */
function supabase() {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
    }
    client = createClient(url, key, { auth: { persistSession: false } });
  }
  return client;
}

/** Private bucket with the original model files. */
export function storage() {
  return supabase().storage.from(ASSET_BUCKET);
}

/** Public bucket with WebP thumbnails. */
export function thumbStorage() {
  return supabase().storage.from(THUMB_BUCKET);
}

/** Public URL for a thumbnail. `version` busts caches when the image is replaced. */
export function thumbUrl(path: string | null, version?: Date | null) {
  if (!path) return null;
  const base = process.env.SUPABASE_URL;
  if (!base) return null;
  const v = version ? `?v=${version.getTime()}` : "";
  return `${base}/storage/v1/object/public/${THUMB_BUCKET}/${path}${v}`;
}

export function modelExt(fileName: string): ModelExt | null {
  const ext = fileName.split(".").pop()?.toLowerCase();
  return ext === "glb" || ext === "gltf" ? ext : null;
}
