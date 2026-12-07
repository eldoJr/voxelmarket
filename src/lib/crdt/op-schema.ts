import { z } from "zod";

/** Validation for ops arriving from clients. Bounds keep a bad client from wrecking a scene. */
const finite = z.number().finite();
const vec = (min: number, max: number) =>
  z.tuple([finite.min(min).max(max), finite.min(min).max(max), finite.min(min).max(max)]);

const stamp = z.tuple([z.number().int().min(1).max(2_000_000_000), z.string().min(1).max(64)]);
const id = z.string().min(1).max(40);

export const opSchema = z.discriminatedUnion("f", [
  z.object({ id, f: z.literal("assetId"), v: z.string().min(1).max(40), t: stamp }),
  z.object({ id, f: z.literal("position"), v: vec(-10_000, 10_000), t: stamp }),
  z.object({ id, f: z.literal("rotation"), v: vec(-100, 100), t: stamp }),
  z.object({ id, f: z.literal("scale"), v: vec(0.001, 1_000), t: stamp }),
  z.object({ id, f: z.literal("deleted"), v: z.boolean(), t: stamp }),
]);

export const opsSchema = z.array(opSchema).min(1).max(200);
