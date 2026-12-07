"use client";

import {
  AmbientLight,
  Box3,
  DirectionalLight,
  type Material,
  type Mesh,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const FOV = 35;

/**
 * Renders a GLB/GLTF (from a URL or object URL) to a transparent 4:3 image.
 * Camera framing is a fixed 3/4 view fitted to the model's bounding sphere,
 * so every thumbnail in the catalog looks consistent.
 * Returns WebP where the browser can encode it, otherwise PNG.
 */
export async function renderThumbnail(url: string, width = 800, height = 600): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  try {
    const gltf = await new GLTFLoader().loadAsync(url);
    const scene = new Scene();
    scene.add(gltf.scene);
    scene.add(new AmbientLight(0xffffff, 0.7));
    const key = new DirectionalLight(0xffffff, 1.8);
    key.position.set(5, 8, 5);
    const fill = new DirectionalLight(0xffffff, 0.5);
    fill.position.set(-6, 3, -4);
    scene.add(key, fill);

    const box = new Box3().setFromObject(gltf.scene);
    const center = box.getCenter(new Vector3());
    const radius = box.getSize(new Vector3()).length() / 2 || 1;
    const camera = new PerspectiveCamera(FOV, width / height, radius / 100, radius * 100);
    const distance = (radius / Math.sin(((FOV * Math.PI) / 180) / 2)) * 1.02;
    camera.position.copy(center).addScaledVector(new Vector3(1, 0.65, 1.25).normalize(), distance);
    camera.lookAt(center);

    renderer.render(scene, camera);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
    if (!blob) throw new Error("Could not encode thumbnail");

    gltf.scene.traverse((o) => {
      const mesh = o as Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      mats.forEach((m: Material) => m.dispose());
    });
    return blob;
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/** Uploads a rendered thumbnail through the API's signed-URL flow. */
export async function uploadThumbnail(
  blob: Blob,
  api: {
    create: (contentType: "image/webp" | "image/png") => Promise<{ signedUrl: string; path: string }>;
    complete: (path: string) => Promise<unknown>;
  },
) {
  // Safari can't encode WebP and silently returns PNG; send whatever we got.
  const contentType = blob.type === "image/webp" ? "image/webp" : "image/png";
  const { signedUrl, path } = await api.create(contentType);
  const res = await fetch(signedUrl, {
    method: "PUT",
    headers: { "content-type": contentType, "x-upsert": "true", "cache-control": "max-age=31536000" },
    body: blob,
  });
  if (!res.ok) throw new Error(`Thumbnail upload failed (${res.status})`);
  await api.complete(path);
}
