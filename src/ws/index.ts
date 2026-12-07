/**
 * Real-time collaboration server. Runs as its own Node process next to Next.js,
 * because serverless hosts (e.g. Vercel) can't hold WebSocket connections.
 *
 *   npm run ws:dev                         (watch mode)
 *   npm run build:ws && npm run start:ws   (production)
 */
import { Sentry } from "@/ws/sentry"; // must be first
import { createServer } from "node:http";
import { applyWSSHandler } from "@trpc/server/adapters/ws";
import { WebSocketServer } from "ws";
import { db } from "@/server/db";
import { flushAll, stats } from "@/ws/rooms";
import { createWsContext, wsRouter } from "@/ws/router";

const PORT = Number(process.env.WS_PORT ?? process.env.PORT ?? 3001);
const ALLOWED_ORIGINS = (process.env.WS_ALLOWED_ORIGINS ?? "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
const startedAt = Date.now();

/**
 * GET /health        liveness: the process is up
 * GET /health?db=1   readiness: also checks the database
 */
const http = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/health") {
    let dbUp: boolean | undefined;
    if (url.searchParams.has("db")) {
      dbUp = await db.$queryRaw`SELECT 1`.then(
        () => true,
        () => false,
      );
    }
    const ok = dbUp !== false;
    res.writeHead(ok ? 200 : 503, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(
      JSON.stringify({
        status: ok ? "ok" : "degraded",
        ...(dbUp === undefined ? {} : { db: dbUp ? "up" : "down" }),
        uptimeSec: Math.round((Date.now() - startedAt) / 1000),
        ...stats(),
        connections: wss.clients.size,
      }),
    );
    return;
  }
  res.writeHead(404).end();
});

const wss = new WebSocketServer({
  server: http,
  maxPayload: 256 * 1024,
  // Only browsers on our own site may connect.
  verifyClient: ({ origin }, done) => done(ALLOWED_ORIGINS.includes(origin), 403),
});

const handler = applyWSSHandler({
  wss,
  router: wsRouter,
  createContext: createWsContext,
  keepAlive: { enabled: true, pingMs: 25_000, pongWaitMs: 5_000 },
  onError: ({ path, error }) => {
    // Auth failures, rejected ops and bad input are expected; report only real faults.
    if (["UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "BAD_REQUEST"].includes(error.code)) return;
    console.error(`[ws] ${path ?? "?"}:`, error.message);
    Sentry.captureException(error.cause ?? error, { tags: { procedure: path ?? "unknown" } });
  },
});

http.listen(PORT, () => {
  console.log(`[ws] listening on :${PORT} (origins: ${ALLOWED_ORIGINS.join(", ")})`);
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("[ws] shutting down, saving scenes…");
  handler.broadcastReconnectNotification();
  await flushAll();
  wss.close();
  http.close();
  await Promise.all([db.$disconnect(), Sentry.close(2000)]);
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
