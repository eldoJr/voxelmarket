# Deploying VoxelMarket

Three pieces, each on the host that suits it:

| Piece | Where | Why |
|---|---|---|
| Web app (Next.js) | **Vercel** | Serverless pages and API, image optimization, previews per branch |
| Collaboration server (`src/ws`) | **Render** or **Railway** | Needs an always-on process to hold WebSocket connections |
| Database + file storage | **Supabase** | Already set up in development |

Sentry is optional for both services.

```
browser ──https──▶ Vercel (Next.js) ──▶ Supabase Postgres / Storage
   │                                          ▲
   └──wss──▶ Render/Railway (ws server) ──────┘
```

## 1. Supabase

Use a separate project for production, so test data never mixes with real data.

1. Create the project and copy the connection strings and keys, as in development.
2. From your machine, with the production values in a temporary env file:
   ```bash
   DATABASE_URL=... DIRECT_URL=... npx prisma migrate deploy
   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/setup-storage.mjs
   ```
3. Optional demo content: `npm run db:seed -- you@example.com` with the same variables.

Run `prisma migrate deploy` again whenever a new migration is added, before or right after the deploy that needs it. Migrations here only add columns or tables, except where the migration file says otherwise.

## 2. Web app on Vercel

1. Import the repo in Vercel. The framework is detected automatically; `postinstall` runs `prisma generate`.
2. Set the environment variables (Production):

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Supabase pooled connection (port 6543, `?pgbouncer=true`) |
   | `DIRECT_URL` | Supabase direct connection (port 5432) |
   | `AUTH_SECRET` | `npx auth secret`. **Use the same value on the ws server.** |
   | `AUTH_URL` | `https://your-domain` |
   | `AUTH_RESEND_KEY`, `AUTH_EMAIL_FROM` | Resend key and a sender on a **verified domain** |
   | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | From Supabase → Settings → API Keys |
   | `NEXT_PUBLIC_WS_URL` | `wss://your-ws-host` (from step 3) |
   | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | Optional |
   | `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Optional, uploads source maps |

3. Deploy. Check `https://your-domain/api/health` returns `{"status":"ok","db":"up",...}`.

`NEXT_PUBLIC_*` values are baked in at build time: redeploy after changing them.

## 3. Collaboration server

### Render

1. Dashboard → **New → Blueprint** → select this repo. Render reads `render.yaml`.
2. Fill in `DATABASE_URL`, `AUTH_SECRET` (same as Vercel), `WS_ALLOWED_ORIGINS` (`https://your-domain`, comma-separate several) and optionally `SENTRY_DSN`.
3. After deploy, copy the service URL, change `https://` to `wss://`, and set it as `NEXT_PUBLIC_WS_URL` on Vercel. Redeploy Vercel.

Use a paid instance: free instances sleep, which drops every open scene.

### Railway

1. **New project → Deploy from GitHub repo**.
2. Service → Settings → Build: set **Dockerfile path** to `Dockerfile.ws`.
3. Variables: the same four as Render. Railway sets `PORT` itself.
4. Settings → Networking → **Generate domain**, then set `NEXT_PUBLIC_WS_URL=wss://<that domain>` on Vercel.
5. Health check path: `/health`.

### Check it
- `https://your-ws-host/health` → `{"status":"ok",...}`
- `https://your-ws-host/health?db=1` → also checks the database
- Open a scene on the live site: the toolbar shows **Live**.

Run a single instance. Scenes are held in memory by the process that owns them; two instances would split users of the same scene. Scaling out needs a shared pub/sub (for example Redis) and is not set up.

## 4. Sentry (optional)

1. Create a Sentry project for Next.js. Copy the DSN into `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN` on Vercel and `SENTRY_DSN` on the ws server.
2. For readable stack traces, create an auth token (Settings → Auth Tokens) and set `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` on Vercel.

With no DSN, Sentry is disabled and sends nothing.

## 5. Uptime monitoring

Point any uptime checker (Better Stack, UptimeRobot, Render/Railway's own) at:
- `https://your-domain/api/health` (returns 503 if the database is unreachable)
- `https://your-ws-host/health?db=1`

## Docker / self-hosting

Both services have production images:

```bash
docker compose up --build        # web on :3000, ws on :3001, using .env
```

To run them on any container host, build with the public values as build args:

```bash
docker build -t voxelmarket-web \
  --build-arg SUPABASE_URL=https://xxx.supabase.co \
  --build-arg NEXT_PUBLIC_WS_URL=wss://ws.example.com .
docker build -f Dockerfile.ws -t voxelmarket-ws .
```

Set `AUTH_TRUST_HOST=true` (already set in the web image) and `AUTH_URL` to the public URL when running behind a reverse proxy.

## Release checklist

- [ ] `prisma migrate deploy` run against production
- [ ] `AUTH_SECRET` identical on web and ws
- [ ] `WS_ALLOWED_ORIGINS` lists every public URL of the web app (including `www.` if used)
- [ ] `NEXT_PUBLIC_WS_URL` uses `wss://`
- [ ] Resend sender on a verified domain
- [ ] Both health checks green
