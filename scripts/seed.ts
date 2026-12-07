/**
 * Imports sample models from the Khronos glTF Sample Assets repository as published,
 * openly licensed assets owned by your account.
 *
 *   npm run db:seed -- you@example.com            import
 *   npm run db:seed -- you@example.com --dry-run  only check licenses and files
 *
 * Each model's license is read from its metadata.json at run time. Models whose
 * license doesn't map exactly to one we support are skipped. Safe to re-run:
 * models already imported (same title, same owner) are skipped.
 *
 * Thumbnails need WebGL, so they're made in the browser: open /dashboard and
 * click "Make missing thumbnails".
 */
import type { Category, License } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import { db } from "@/server/db";

const RAW = "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models";
const MAX_BYTES = 50 * 1024 * 1024;

const MODELS: { name: string; title: string; category: Category; tags: string[] }[] = [
  { name: "Avocado", title: "Avocado", category: "NATURE", tags: ["food", "fruit", "pbr"] },
  { name: "BoomBox", title: "Boom Box", category: "PROPS", tags: ["audio", "retro", "pbr"] },
  { name: "Lantern", title: "Lantern", category: "PROPS", tags: ["light", "medieval"] },
  { name: "WaterBottle", title: "Water Bottle", category: "PROPS", tags: ["bottle", "pbr"] },
  { name: "Fox", title: "Fox", category: "CHARACTERS", tags: ["animal", "low-poly", "animated"] },
  { name: "ToyCar", title: "Toy Car", category: "VEHICLES", tags: ["toy", "car"] },
  { name: "SheenChair", title: "Sheen Chair", category: "PROPS", tags: ["furniture", "chair", "fabric"] },
  { name: "AntiqueCamera", title: "Antique Camera", category: "PROPS", tags: ["camera", "vintage"] },
  { name: "ChronographWatch", title: "Chronograph Watch", category: "PROPS", tags: ["watch", "metal"] },
  { name: "BarramundiFish", title: "Barramundi Fish", category: "NATURE", tags: ["fish", "animal"] },
  { name: "Corset", title: "Corset", category: "PROPS", tags: ["clothing", "fabric"] },
  { name: "DamagedHelmet", title: "Damaged Helmet", category: "SCIFI", tags: ["helmet", "sci-fi", "pbr"] },
  { name: "CarConcept", title: "Car Concept", category: "VEHICLES", tags: ["car", "concept"] },
  { name: "DragonAttenuation", title: "Glass Dragon", category: "FANTASY", tags: ["dragon", "glass"] },
];

const SPDX: Record<string, License> = {
  "CC0-1.0": "CC0",
  "CC-BY-4.0": "CC_BY",
  "CC-BY-SA-4.0": "CC_BY_SA",
  "CC-BY-NC-4.0": "CC_BY_NC",
};
// When a model has several licensed parts, the whole carries the strictest terms.
const STRICTNESS: License[] = ["CC0", "CC_BY", "CC_BY_SA", "CC_BY_NC"];

type Legal = { spdx?: string; license?: string; artist?: string; year?: string };

function resolveLicense(legal: Legal[]): License | null {
  const mapped = legal.map((l) => SPDX[l.spdx ?? l.license ?? ""]);
  if (mapped.length === 0 || mapped.some((m) => !m)) return null;
  // SA and NC aren't comparable; refuse to guess.
  if (mapped.includes("CC_BY_SA") && mapped.includes("CC_BY_NC")) return null;
  return mapped.reduce((a, b) => (STRICTNESS.indexOf(b) > STRICTNESS.indexOf(a) ? b : a));
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const email = args.find((a) => a.includes("@"))?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run db:seed -- you@example.com [--dry-run]");
    process.exit(1);
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  const bucket = createClient(url, key, { auth: { persistSession: false } }).storage.from(
    process.env.SUPABASE_ASSET_BUCKET ?? "assets",
  );

  const owner = dryRun
    ? null
    : await db.user.upsert({ where: { email }, create: { email }, update: {}, select: { id: true } });

  let imported = 0;
  for (const m of MODELS) {
    const label = m.name.padEnd(18);
    const meta = await fetch(`${RAW}/${m.name}/metadata.json`).then((r) => (r.ok ? r.json() : null));
    if (!meta) {
      console.log(`${label} skip: no metadata`);
      continue;
    }
    const legal: Legal[] = meta.legal ?? [];
    const license = resolveLicense(legal);
    if (!license) {
      console.log(`${label} skip: license ${legal.map((l) => l.spdx ?? l.license).join(" + ")} not supported`);
      continue;
    }

    const glbUrl = `${RAW}/${m.name}/glTF-Binary/${m.name}.glb`;
    const head = await fetch(glbUrl, { method: "HEAD" });
    const size = Number(head.headers.get("content-length") ?? 0);
    if (!head.ok) {
      console.log(`${label} skip: no single-file GLB`);
      continue;
    }
    if (size > MAX_BYTES) {
      console.log(`${label} skip: ${(size / 1e6).toFixed(0)} MB is over the 50 MB limit`);
      continue;
    }
    if (dryRun || !owner) {
      console.log(`${label} ok: ${license}, ${(size / 1e6).toFixed(1)} MB`);
      continue;
    }

    const existing = await db.asset.findFirst({ where: { ownerId: owner.id, title: m.title }, select: { id: true } });
    if (existing) {
      console.log(`${label} skip: already imported`);
      continue;
    }

    const artists = [...new Set(legal.map((l) => l.artist).filter(Boolean))].join(", ");
    const description =
      `${meta.summary ?? ""}\n\nOriginal by ${artists || "the Khronos Group"}, from the Khronos glTF Sample Assets ` +
      `(github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/${m.name}).`;

    const asset = await db.asset.create({
      data: {
        title: m.title,
        description: description.trim(),
        tags: m.tags,
        category: m.category,
        license,
        fileName: `${m.name}.glb`,
        ownerId: owner.id,
      },
    });
    try {
      const body = await fetch(glbUrl).then((r) => {
        if (!r.ok) throw new Error(`download failed (${r.status})`);
        return r.arrayBuffer();
      });
      const path = `${owner.id}/${asset.id}/model.glb`;
      const { error } = await bucket.upload(path, body, { contentType: "model/gltf-binary", upsert: false });
      if (error) throw new Error(error.message);
      await db.asset.update({
        where: { id: asset.id },
        data: { storagePath: path, sizeBytes: body.byteLength, uploadedAt: new Date(), published: true },
      });
      imported++;
      console.log(`${label} imported: ${license}, ${(body.byteLength / 1e6).toFixed(1)} MB`);
    } catch (err) {
      await db.asset.delete({ where: { id: asset.id } });
      console.log(`${label} failed: ${(err as Error).message}`);
    }
  }

  if (!dryRun) {
    console.log(`\nImported ${imported} models. Open /dashboard and click "Make missing thumbnails".`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
