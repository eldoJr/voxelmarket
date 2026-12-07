// Creates (or updates) the Supabase Storage buckets.
//   assets      private: original GLB/GLTF files, served via short-lived signed URLs
//   thumbnails  public:  small WebP previews, cacheable by browsers and the CDN
// Usage: npm run storage:setup
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env first.");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

const buckets = [
  {
    name: process.env.SUPABASE_ASSET_BUCKET ?? "assets",
    options: {
      public: false,
      fileSizeLimit: "50MB",
      allowedMimeTypes: ["model/gltf-binary", "model/gltf+json"],
    },
    label: "private, 50MB, GLB/GLTF only",
  },
  {
    name: process.env.SUPABASE_THUMB_BUCKET ?? "thumbnails",
    options: {
      public: true,
      fileSizeLimit: "2MB",
      allowedMimeTypes: ["image/webp", "image/png"],
    },
    label: "public, 2MB, WebP/PNG only",
  },
];

let failed = false;
for (const b of buckets) {
  const { data: existing } = await supabase.storage.getBucket(b.name);
  const { error } = existing
    ? await supabase.storage.updateBucket(b.name, b.options)
    : await supabase.storage.createBucket(b.name, b.options);
  if (error) {
    failed = true;
    console.error(`Failed to ${existing ? "update" : "create"} bucket "${b.name}":`, error.message);
  } else {
    console.log(`Bucket "${b.name}" ${existing ? "updated" : "created"} (${b.label}).`);
  }
}
process.exit(failed ? 1 : 0);
