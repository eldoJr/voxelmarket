# VoxelMarket

> An open-source 3D model library with real-time collaboration, where artists share free assets and teams co-edit scenes in the browser.

VoxelMarket is a full-stack Next.js app with a tRPC backend, PostgreSQL (Supabase) and Prisma. Artists upload GLB/GLTF models, publish them under a Creative Commons license, and anyone can preview and download them for free. The core technical piece is a real-time collaboration layer: a WebSocket server and a hand-written CRDT let several people move, rotate and scale objects in the same scene at once.

## Stack
`Next.js 14`, `tRPC 11`, `PostgreSQL (Supabase)`, `Prisma`, `Auth.js`, `Supabase Storage`, `three.js / React Three Fiber`, `Docker`, `Sentry`

## Features
- **Passwordless sign-in** with a 6-digit email code (Auth.js + Resend), with brute-force protection.
- **Uploads** straight from the browser to Supabase Storage via signed URLs, with progress. Models stay in a private bucket; previews and downloads use short-lived signed URLs.
- **3D preview** in the browser, plus automatic thumbnails rendered client-side.
- **Explore**: Postgres full-text search (weighted title > tags/category > description, prefix matching), filters for category, tags and license, sorting, pagination. All state lives in the URL.
- **Free downloads** of published assets, with license info and a ready-made credit line.
- **Live scenes**: invite teammates as editors or viewers, see who's online and what they have selected, edit together in real time.

## How collaboration works
Each object field (position, rotation, scale, deleted) is a last-writer-wins register stamped with a Lamport clock and a replica id ([src/lib/crdt/scene-crdt.ts](src/lib/crdt/scene-crdt.ts)). Merging is commutative, associative and idempotent, so every client converges regardless of message order. The WebSocket server ([src/ws/](src/ws/)) runs as its own process because serverless hosts can't keep sockets open; it validates every op, relays it, and saves snapshots to Postgres. Browsers authenticate to it with a 60-second ticket signed by the Next.js app.

## Getting started

Requirements: Node 20+, a Supabase project, a Resend account.

```bash
cp .env.example .env          # fill in the values, see comments in the file
npm install
npx prisma migrate deploy     # create tables
npm run storage:setup         # create the storage buckets
npm run db:seed -- you@example.com   # optional: import CC0/CC BY sample models owned by your account
npm run dev:all               # Next.js on :3000 + collaboration server on :3001
```

| Script | What it does |
|---|---|
| `npm run dev:all` | Next.js and the WebSocket server together, in watch mode |
| `npm run dev` / `npm run ws:dev` | Each one separately |
| `npm run build` / `npm run build:ws` | Production builds of the app and the WebSocket server |
| `npm run storage:setup` | Creates or updates the `assets` (private) and `thumbnails` (public) buckets |
| `npm run db:seed -- <email>` | Imports sample models from the Khronos glTF Sample Assets |

## Deployment
See [DEPLOY.md](DEPLOY.md): Vercel for the web app, Railway or Render for the WebSocket server, Supabase for the database and storage, Sentry for errors. `docker compose up` runs both services locally from production images.

## Roadmap

### 1. Skeleton & Authentication ✅
- [x] Next.js 14 with app router and tRPC
- [x] Prisma schema for users, assets, scenes and memberships
- [x] Passwordless sign-in with an email code (Auth.js + Resend)
- [x] Protected routes, role-based procedures, session middleware

### 2. Asset Upload & Preview ✅
- [x] Signed-URL uploads to Supabase Storage
- [x] Prisma mutations for asset creation and storage path tracking
- [x] three.js GLTF viewer
- [x] Drag-and-drop upload zone with progress

### 3. Real-time Collaboration Engine ✅
- [x] WebSocket server alongside the tRPC backend
- [x] Minimal CRDT for position/rotation/scale
- [x] Sync logic: broadcast transforms, join/leave, presence
- [x] Editor UI subscribed to live state via tRPC subscriptions

### 4. Search, Filters & Downloads ✅
- [x] Full-text search over asset metadata with native Postgres search
- [x] Filter UI for categories, tags and license
- [x] Free downloads with license and credit information
- [x] Client-rendered thumbnails

### 5. Deployment & Observability
- [x] Dockerfiles and docker-compose for the app and the WebSocket server
- [x] Deployment config for Vercel (app) and Railway/Render (WebSocket server)
- [x] Prisma migrations and seed data for a demo
- [x] Error tracking (Sentry) and health-check endpoints
- [ ] Deploy (requires your accounts, see DEPLOY.md)

## License
Code: not chosen yet (add a `LICENSE` file). Each 3D model carries its own Creative Commons license, shown on its page.
