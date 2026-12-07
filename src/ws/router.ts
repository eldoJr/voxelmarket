import { on } from "node:events";
import { initTRPC, TRPCError } from "@trpc/server";
import type { CreateWSSContextFnOptions } from "@trpc/server/adapters/ws";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { opsSchema } from "@/lib/crdt/op-schema";
import type { Op, SceneState } from "@/lib/crdt/scene-crdt";
import { verifyTicket } from "@/lib/ws-ticket";
import { db } from "@/server/db";
import { getRoom, releaseRoom, type PublicPeer, type RoomEvent } from "@/ws/rooms";

/** One context per WebSocket connection. The ticket comes from connectionParams. */
export async function createWsContext({ info }: CreateWSSContextFnOptions) {
  const ticket = info.connectionParams?.ticket;
  if (!ticket) throw new TRPCError({ code: "UNAUTHORIZED", message: "Missing ticket" });
  try {
    const user = await verifyTicket(ticket);
    return { user, replica: randomUUID() };
  } catch {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid or expired ticket" });
  }
}
type WsContext = Awaited<ReturnType<typeof createWsContext>>;

const t = initTRPC.context<WsContext>().create();
const sceneId = z.string().min(1).max(40);

export type JoinEvent =
  | {
      type: "snapshot";
      state: SceneState;
      replica: string;
      role: "OWNER" | "EDITOR" | "VIEWER";
      peers: PublicPeer[];
    }
  | RoomEvent;

export const wsRouter = t.router({
  scene: t.router({
    /**
     * Join a scene. Yields a full snapshot first, then live ops and presence.
     * Leaving (unsubscribe or disconnect) removes the peer from the room.
     */
    join: t.procedure
      .input(z.object({ sceneId }))
      .subscription(async function* ({ ctx, input, signal }): AsyncGenerator<JoinEvent> {
        const member = await db.sceneMember.findUnique({
          where: { sceneId_userId: { sceneId: input.sceneId, userId: ctx.user.userId } },
          select: { role: true },
        });
        if (!member) throw new TRPCError({ code: "NOT_FOUND" });

        const room = await getRoom(input.sceneId);
        // Subscribe before announcing ourselves so we don't miss events.
        const events = on(room.events, "event", { signal });
        room.addPeer({
          replica: ctx.replica,
          userId: ctx.user.userId,
          name: ctx.user.name,
          role: member.role,
        });
        try {
          yield {
            type: "snapshot",
            state: room.state,
            replica: ctx.replica,
            role: member.role,
            peers: room.publicPeers(),
          };
          for await (const [event] of events as AsyncIterable<[RoomEvent]>) {
            // The sender already applied its own ops locally.
            if (event.type === "ops" && event.from === ctx.replica) continue;
            yield event;
          }
        } finally {
          room.removePeer(ctx.replica);
          void releaseRoom(room);
        }
      }),

    /** Send a batch of local ops. (Named `push` because `apply` is reserved by tRPC.) */
    push: t.procedure
      .input(z.object({ sceneId, ops: opsSchema }))
      .mutation(async ({ ctx, input }) => {
        const room = await getRoom(input.sceneId);
        try {
          await room.applyFrom(ctx.replica, input.ops as Op[]);
        } catch (err) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: err instanceof Error ? err.message : "Rejected",
          });
        }
      }),

    select: t.procedure
      .input(z.object({ sceneId, objectId: z.string().max(40).nullable() }))
      .mutation(async ({ ctx, input }) => {
        const room = await getRoom(input.sceneId);
        room.setSelection(ctx.replica, input.objectId);
      }),
  }),
});

export type WsRouter = typeof wsRouter;
