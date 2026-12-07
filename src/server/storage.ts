import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const ASSET_BUCKET = process.env.SUPABASE_ASSET_BUCKET ?? "assets";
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
export function storage() {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
    }
    client = createClient(url, key, { auth: { persistSession: false } });
  }
  return client.storage.from(ASSET_BUCKET);
}

export function modelExt(fileName: string): ModelExt | null {
  const ext = fileName.split(".").pop()?.toLowerCase();
  return ext === "glb" || ext === "gltf" ? ext : null;
}
