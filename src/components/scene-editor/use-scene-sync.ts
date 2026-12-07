"use client";

import { createTRPCClient, createWSClient, wsLink } from "@trpc/client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyOps,
  LamportClock,
  maxClock,
  type FieldName,
  type ObjectFields,
  type Op,
  type SceneState,
} from "@/lib/crdt/scene-crdt";
import { useTRPCClient } from "@/trpc/react";
import type { PublicPeer } from "@/ws/rooms";
import type { WsRouter } from "@/ws/router";

export type SyncStatus = "connecting" | "live" | "offline";
export type Role = "OWNER" | "EDITOR" | "VIEWER";

/** A local edit before it is stamped. */
export type Edit = {
  [K in FieldName]: { id: string; f: K; v: ObjectFields[K] };
}[FieldName];

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:3001";
/** Drag edits are coalesced and sent at most this often. */
const FLUSH_MS = 40;

/**
 * Connects to the collaboration server for one scene and keeps a local CRDT
 * replica in sync. Local edits apply immediately (optimistic) and are sent in
 * small batches; remote ops merge in as they arrive.
 *
 * While disconnected the scene is read-only. On reconnect the server sends a
 * fresh snapshot with a new replica id, so there is never an offline queue to
 * reconcile.
 */
export function useSceneSync(sceneId: string) {
  const app = useTRPCClient();
  const [state, setState] = useState<SceneState>({});
  const [peers, setPeers] = useState<PublicPeer[]>([]);
  const [status, setStatus] = useState<SyncStatus>("connecting");
  const [role, setRole] = useState<Role | null>(null);
  const [replica, setReplica] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clockRef = useRef<LamportClock | null>(null);
  const clientRef = useRef<ReturnType<typeof createTRPCClient<WsRouter>> | null>(null);
  const pending = useRef(new Map<string, Op>());
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let disposed = false;
    const wsClient = createWSClient({
      url: WS_URL,
      // A fresh ticket on every (re)connect; tickets live 60 seconds.
      connectionParams: async () => {
        const { ticket } = await app.scene.wsTicket.mutate({ sceneId });
        return { ticket };
      },
      retryDelayMs: (attempt) => Math.min(1000 * 2 ** attempt, 10_000),
      onOpen: () => !disposed && setError(null),
      onClose: () => {
        if (disposed) return;
        clockRef.current = null;
        setStatus("offline");
      },
    });
    const client = createTRPCClient<WsRouter>({ links: [wsLink({ client: wsClient })] });
    clientRef.current = client;

    const sub = client.scene.join.subscribe(
      { sceneId },
      {
        onData: (e) => {
          if (e.type === "snapshot") {
            pending.current.clear();
            clockRef.current = new LamportClock(e.replica, maxClock(e.state));
            setState(e.state);
            setPeers(e.peers);
            setRole(e.role);
            setReplica(e.replica);
            setStatus("live");
          } else if (e.type === "ops") {
            for (const op of e.ops) clockRef.current?.observe(op.t[0]);
            setState((s) => applyOps(s, e.ops));
          } else {
            setPeers(e.peers);
          }
        },
        onError: (err) => {
          if (disposed) return;
          setError(err.message);
          setStatus("offline");
        },
      },
    );

    return () => {
      disposed = true;
      if (flushTimer.current) clearTimeout(flushTimer.current);
      sub.unsubscribe();
      wsClient.close();
      clientRef.current = null;
    };
  }, [app, sceneId]);

  const flush = useCallback(() => {
    flushTimer.current = null;
    const ops = [...pending.current.values()];
    pending.current.clear();
    if (ops.length === 0 || !clientRef.current) return;
    clientRef.current.scene.push.mutate({ sceneId, ops }).catch((err: Error) => {
      // A rejected batch means our replica disagrees with the server; resync.
      setError(err.message);
    });
  }, [sceneId]);

  /** Stamp, apply locally, and queue for sending. No-op when offline or read-only. */
  const commit = useCallback(
    (edits: Edit[], { immediate = false } = {}) => {
      const clock = clockRef.current;
      if (!clock || role === "VIEWER" || role === null) return;
      const ops = edits.map((e) => ({ ...e, t: clock.tick() }) as Op);
      setState((s) => applyOps(s, ops));
      // Coalesce: only the latest write per (object, field) needs to travel.
      for (const op of ops) pending.current.set(`${op.id}:${op.f}`, op);
      if (immediate) {
        if (flushTimer.current) clearTimeout(flushTimer.current);
        flush();
      } else if (!flushTimer.current) {
        flushTimer.current = setTimeout(flush, FLUSH_MS);
      }
    },
    [flush, role],
  );

  const select = useCallback(
    (objectId: string | null) => {
      clientRef.current?.scene.select.mutate({ sceneId, objectId }).catch(() => {});
    },
    [sceneId],
  );

  return {
    state,
    peers,
    status,
    role,
    replica,
    error,
    canEdit: status === "live" && (role === "OWNER" || role === "EDITOR"),
    commit,
    select,
  };
}
