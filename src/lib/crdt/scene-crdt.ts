/**
 * Minimal CRDT for a shared 3D scene.
 *
 * The scene is a map of objects. Every field of an object (assetId, position,
 * rotation, scale, deleted) is an independent last-writer-wins (LWW) register.
 * Each write carries a stamp [lamport clock, replica id]. Merging keeps the
 * register with the higher stamp, so merge is:
 *   - commutative: apply(a, b) == apply(b, a)
 *   - associative: order of grouping doesn't matter
 *   - idempotent:  applying the same op twice changes nothing
 * Any two replicas that have seen the same set of ops end in the same state,
 * regardless of the order the ops arrived in.
 *
 * Deletion is a tombstone (`deleted: true`) rather than removing the key, so a
 * late-arriving position update can't resurrect a deleted object.
 *
 * Shared by the browser and the WebSocket server. Keep it dependency-free.
 */

export type Vec3 = [number, number, number];
/** [lamport clock, replica id]. Replica id breaks ties deterministically. */
export type Stamp = [clock: number, replica: string];
export type Register<T> = { v: T; t: Stamp };

export type ObjectFields = {
  assetId: string;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  deleted: boolean;
};
export type FieldName = keyof ObjectFields;

export type SceneObject = { [K in FieldName]?: Register<ObjectFields[K]> };
export type SceneState = Record<string, SceneObject>;

/** One field write. A batch of ops is how edits travel over the wire. */
export type Op = {
  [K in FieldName]: { id: string; f: K; v: ObjectFields[K]; t: Stamp };
}[FieldName];

/** Total order on stamps: clock first, then replica id. */
export function compareStamp(a: Stamp, b: Stamp): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;
}

/**
 * Merges one op into the state. Returns the new state (copy-on-write, so
 * React can detect changes) or the same reference if the op lost.
 */
export function applyOp(state: SceneState, op: Op): SceneState {
  const obj = state[op.id];
  const current = obj?.[op.f];
  if (current && compareStamp(op.t, current.t) <= 0) return state;
  return { ...state, [op.id]: { ...obj, [op.f]: { v: op.v, t: op.t } } };
}

export function applyOps(state: SceneState, ops: readonly Op[]): SceneState {
  return ops.reduce(applyOp, state);
}

/** Highest clock value seen in a state. Used to seed a replica's clock. */
export function maxClock(state: SceneState): number {
  let max = 0;
  for (const obj of Object.values(state))
    for (const reg of Object.values(obj)) if (reg && reg.t[0] > max) max = reg.t[0];
  return max;
}

export type VisibleObject = {
  id: string;
  assetId: string;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
};

const ZERO: Vec3 = [0, 0, 0];
const ONE: Vec3 = [1, 1, 1];

/** Objects that exist (have an asset) and aren't deleted, with defaults filled in. */
export function visibleObjects(state: SceneState): VisibleObject[] {
  const out: VisibleObject[] = [];
  for (const [id, o] of Object.entries(state)) {
    if (!o.assetId || o.deleted?.v) continue;
    out.push({
      id,
      assetId: o.assetId.v,
      position: o.position?.v ?? ZERO,
      rotation: o.rotation?.v ?? ZERO,
      scale: o.scale?.v ?? ONE,
    });
  }
  return out;
}

/** Lamport clock for one replica. */
export class LamportClock {
  constructor(
    readonly replica: string,
    private time = 0,
  ) {}
  /** Call before every local write. */
  tick(): Stamp {
    this.time += 1;
    return [this.time, this.replica];
  }
  /** Call for every remote op so local writes always order after what we've seen. */
  observe(clock: number) {
    if (clock > this.time) this.time = clock;
  }
  get now() {
    return this.time;
  }
}
