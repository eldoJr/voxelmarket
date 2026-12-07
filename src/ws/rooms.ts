import { EventEmitter } from "node:events";
import type { CollabRole, Prisma } from "@prisma/client";
import { applyOps, maxClock, type Op, type SceneState } from "@/lib/crdt/scene-crdt";
import { db } from "@/server/db";

/** A connected client in a room. `replica` is unique per connection. */
export type Peer = {
  replica: string;
  userId: string;
  name: string;
  color: string;
  role: CollabRole;
  selection: string | null;
};

export type PublicPeer = Omit<Peer, "role">;

export type RoomEvent =
  | { type: "ops"; ops: Op[]; from: string }
  | { type: "presence"; peers: PublicPeer[] };

const SAVE_DEBOUNCE_MS = 1_000;
const SAVE_MAX_WAIT_MS = 5_000;
const MAX_OBJECTS = 500;
/** Rejects ops whose clock jumps absurdly far ahead, so one client can't "win" every future edit. */
const MAX_CLOCK_LEAP = 100_000;

const COLORS = ["#6366f1", "#ec4899", "#10b981", "#f59e0b", "#06b6d4", "#8b5cf6", "#ef4444", "#84cc16"];
function colorFor(userId: string) {
  let h = 0;
  for (const ch of userId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export class Room {
  readonly events = new EventEmitter();
  readonly peers = new Map<string, Peer>();
  private saveTimer: NodeJS.Timeout | null = null;
  private firstDirtyAt: number | null = null;
  /** Asset ids already verified as placeable in this scene. */
  private allowedAssets = new Set<string>();

  constructor(
    readonly sceneId: string,
    public state: SceneState,
  ) {
    this.events.setMaxListeners(100);
  }

  get clock() {
    return maxClock(this.state);
  }

  publicPeers(): PublicPeer[] {
    return [...this.peers.values()].map((p) => ({
      replica: p.replica,
      userId: p.userId,
      name: p.name,
      color: p.color,
      selection: p.selection,
    }));
  }

  addPeer(p: Omit<Peer, "color" | "selection">) {
    const peer: Peer = { ...p, color: colorFor(p.userId), selection: null };
    this.peers.set(p.replica, peer);
    this.emit({ type: "presence", peers: this.publicPeers() });
    return peer;
  }

  removePeer(replica: string) {
    this.peers.delete(replica);
    this.emit({ type: "presence", peers: this.publicPeers() });
  }

  setSelection(replica: string, selection: string | null) {
    const peer = this.peers.get(replica);
    if (!peer || peer.selection === selection) return;
    peer.selection = selection;
    this.emit({ type: "presence", peers: this.publicPeers() });
  }

  /** Validates and merges a batch of ops from one peer, then broadcasts them. */
  async applyFrom(replica: string, ops: Op[]) {
    const peer = this.peers.get(replica);
    if (!peer) throw new Error("Not joined");
    if (peer.role === "VIEWER") throw new Error("Viewers can't edit");

    const ceiling = this.clock + MAX_CLOCK_LEAP;
    for (const op of ops) {
      if (op.t[1] !== replica) throw new Error("Stamp replica mismatch");
      if (op.t[0] > ceiling) throw new Error("Clock leap too large");
    }

    const newIds = new Set(ops.map((o) => o.id).filter((id) => !this.state[id]));
    if (Object.keys(this.state).length + newIds.size > MAX_OBJECTS)
      throw new Error(`Scene is limited to ${MAX_OBJECTS} objects`);

    const assetIds = [...new Set(ops.flatMap((o) => (o.f === "assetId" ? [o.v] : [])))];
    await this.assertAssetsAllowed(assetIds);

    this.state = applyOps(this.state, ops);
    this.emit({ type: "ops", ops, from: replica });
    this.scheduleSave();
  }

  /** Same rule as scene.assetUrls: published, or owned by a member of this scene. */
  private async assertAssetsAllowed(ids: string[]) {
    const unknown = ids.filter((id) => !this.allowedAssets.has(id));
    if (unknown.length === 0) return;
    const members = await db.sceneMember.findMany({
      where: { sceneId: this.sceneId },
      select: { userId: true },
    });
    const ok = await db.asset.findMany({
      where: {
        id: { in: unknown },
        uploadedAt: { not: null },
        OR: [{ published: true }, { ownerId: { in: members.map((m) => m.userId) } }],
      },
      select: { id: true },
    });
    if (ok.length !== unknown.length) throw new Error("Asset not available in this scene");
    ok.forEach((a) => this.allowedAssets.add(a.id));
  }

  private emit(e: RoomEvent) {
    this.events.emit("event", e);
  }

  private scheduleSave() {
    const now = Date.now();
    this.firstDirtyAt ??= now;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    const wait = Math.max(0, Math.min(SAVE_DEBOUNCE_MS, this.firstDirtyAt + SAVE_MAX_WAIT_MS - now));
    this.saveTimer = setTimeout(() => void this.flush(), wait);
  }

  async flush() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (this.firstDirtyAt === null) return;
    this.firstDirtyAt = null;
    try {
      await db.scene.update({
        where: { id: this.sceneId },
        data: { state: this.state as unknown as Prisma.InputJsonValue },
      });
    } catch (err) {
      console.error(`[ws] failed to save scene ${this.sceneId}:`, err);
    }
  }
}

const rooms = new Map<string, Promise<Room>>();

export function getRoom(sceneId: string): Promise<Room> {
  let room = rooms.get(sceneId);
  if (!room) {
    room = db.scene
      .findUniqueOrThrow({ where: { id: sceneId }, select: { state: true } })
      .then((s) => new Room(sceneId, (s.state ?? {}) as unknown as SceneState));
    room.catch(() => rooms.delete(sceneId));
    rooms.set(sceneId, room);
  }
  return room;
}

/** Saves and unloads a room once its last peer has left. */
export async function releaseRoom(room: Room) {
  if (room.peers.size > 0) return;
  await room.flush();
  if (room.peers.size === 0) rooms.delete(room.sceneId);
}

export async function flushAll() {
  await Promise.all([...rooms.values()].map(async (r) => (await r).flush()));
}

export function stats() {
  return { rooms: rooms.size };
}
