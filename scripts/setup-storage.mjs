// Creates (or updates) the private Supabase Storage bucket for 3D assets.
// Usage: npm run storage:setup
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const bucket = process.env.SUPABASE_ASSET_BUCKET ?? "assets";
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env first.");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const options = {
  public: false,
  fileSizeLimit: "50MB",
  allowedMimeTypes: ["model/gltf-binary", "model/gltf+json"],
};

const { data: existing } = await supabase.storage.getBucket(bucket);
const { error } = existing
  ? await supabase.storage.updateBucket(bucket, options)
  : await supabase.storage.createBucket(bucket, options);

if (error) {
  console.error(`Failed to ${existing ? "update" : "create"} bucket "${bucket}":`, error.message);
  process.exit(1);
}
console.log(`Bucket "${bucket}" ${existing ? "updated" : "created"} (private, 50MB, GLB/GLTF only).`);
