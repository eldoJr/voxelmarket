<div align="center">

# VoxelMarket

**An open-source 3D model library where teams edit scenes together, live, in the browser.**

Upload a GLB, publish it under Creative Commons, and anyone can preview and download it for free.
Open a shared scene and move, rotate and scale models with your team in real time.

`Next.js 14` · `tRPC 11` · `Prisma` · `Supabase` · `Auth.js` · `three.js` · `WebSockets + CRDT`

</div>

![Two people editing the same scene: Mira's selection on the fox is outlined in orange, the chair is selected locally with transform handles](docs/screenshots/scene-editor.png)

<p align="center"><sub>Two people in the same scene. Mira has the fox selected (orange); you're moving the chair.</sub></p>

---

## Features

### Live collaborative scenes
Invite teammates by email as editors or viewers. Everyone sees who's online, what they have selected, and every move, rotation and scale as it happens. Conflicting edits resolve the same way on every screen, with no locking and no "someone else is editing" dialogs.

### Search that finds what you mean
<img src="docs/screenshots/explore-filtered.png" alt="Explore page filtered to Props under CC0, showing five results" />

Postgres full-text search ranks title matches above tags and category, and those above descriptions. Typing `pin` finds *Pine*; `trees` finds *tree*. Filter by category, license and tag, sort by relevance, popularity or date. Every filter lives in the URL, so a search can be bookmarked or shared, and the page works without JavaScript.

### Preview before you download
<img src="docs/screenshots/asset.png" alt="Asset page with an interactive 3D preview of a boom box, a download button and its CC0 license" />

Orbit and zoom any model in the browser. Downloads are one click, free, and come with the license terms and a ready-made credit line for licenses that require attribution.

### Upload in seconds
<img src="docs/screenshots/dashboard.png" alt="Dashboard with a drag-and-drop upload zone, a list of scenes and a library of uploaded models with thumbnails" />

Drop a GLB and it goes straight from the browser to storage with a progress bar. A thumbnail is rendered automatically from a consistent three-quarter view. Edit details, pick a license, publish when ready.

### Light and dark, by default

<table>
  <tr>
    <td><img src="docs/screenshots/explore.png" alt="Explore page in light mode" /></td>
    <td><img src="docs/screenshots/explore-dark.png" alt="Explore page in dark mode" /></td>
  </tr>
</table>

Follows the system theme, including scrollbars and form controls. The interface is deliberately compact and quiet so the models stay the focus.

### Passwordless sign-in
<img src="docs/screenshots/login.png" alt="Sign-in page asking only for an email address" width="49%" align="right" />

Enter an email, type the 6-digit code. Codes expire in 10 minutes, work once, and five wrong guesses invalidate them. A code instead of a magic link means corporate and iCloud mail scanners can't use it up before you do.

<br clear="right" />

---

## How it works

```mermaid
flowchart LR
  B[Browser] -- HTTPS / tRPC --> W[Next.js app<br/>Vercel]
  B -- WSS / tRPC subscriptions --> S[Collaboration server<br/>Render · Railway]
  B -- signed URLs --> ST[(Supabase Storage<br/>models · thumbnails)]
  W --> DB[(Supabase Postgres)]
  S --> DB
  W -. 60 s ticket .-> B
```

**The CRDT.** Each object in a scene is a set of independent fields (`position`, `rotation`, `scale`, `deleted`). Each field is a last-writer-wins register stamped with `[lamport clock, replica id]`; merging keeps the higher stamp. That makes merges commutative, associative and idempotent, so every client converges to the same scene no matter what order messages arrive in, or if they arrive twice. Deletes are tombstones, so a late move can't bring an object back. The whole thing is about 75 lines of code with no dependencies: [`src/lib/crdt/scene-crdt.ts`](src/lib/crdt/scene-crdt.ts).

**The server.** Serverless hosts can't hold WebSocket connections, so collaboration runs as its own small Node process ([`src/ws/`](src/ws/)). It keeps each open scene in memory, validates every op (role, stamp ownership, value bounds, asset access), relays it to the other people in the room, and saves a snapshot to Postgres a second after edits stop. Browsers prove who they are with a 60-second ticket signed by the Next.js app, which works even when the two run on different domains.

**Files.** Models live in a private bucket and are served through short-lived signed URLs. Uploads go straight from the browser to storage; the server only issues the URL and then confirms the file actually landed before marking the asset uploaded. Thumbnails are rendered in the browser with three.js and stored in a separate public bucket so they can be cached.

---

## Getting started

You need Node 20+, a [Supabase](https://supabase.com) project and a [Resend](https://resend.com) account (for sign-in emails).

```bash
git clone https://github.com/<you>/voxelmarket && cd voxelmarket
npm install
cp .env.example .env               # fill in the values, each one is explained in the file
npx prisma migrate deploy          # create the tables
npm run storage:setup              # create the storage buckets
npm run db:seed -- you@example.com # optional: 10 openly licensed sample models
npm run dev:all                    # app on :3000, collaboration server on :3001
```

Open <http://localhost:3000>, sign in with the email you seeded, then click **Make missing thumbnails** on the dashboard.

> **Resend test mode** only delivers to the address you signed up with. Verify a domain in Resend to sign in with other addresses.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev:all` | App and collaboration server together, both in watch mode |
| `npm run dev` · `npm run ws:dev` | Either one on its own |
| `npm run build` · `npm run build:ws` | Production builds (the ws server bundles to a single 14 kB file) |
| `npm run storage:setup` | Creates or updates the `assets` (private) and `thumbnails` (public) buckets |
| `npm run db:seed -- <email> [--dry-run]` | Imports sample models from the [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets), checking each license |
| `npm run db:deploy` | Applies pending database migrations |

### Project layout

```
src/
  app/                 pages and API routes (Next.js app router)
  components/          UI, including scene-editor/ and the upload zone
  lib/crdt/            the scene CRDT and op validation, shared by browser and server
  server/              tRPC routers, Prisma client, storage helpers
  ws/                  the collaboration server
prisma/                schema and migrations
scripts/               storage setup and seed data
```

---

## Deployment

Vercel for the app, Render or Railway for the collaboration server, Supabase for data, Sentry optional. Step-by-step instructions, every environment variable and a release checklist are in **[DEPLOY.md](DEPLOY.md)**. `docker compose up --build` runs both services from their production images.

Health checks: `GET /api/health` on the app and `GET /health?db=1` on the collaboration server. Both return 503 if the database is unreachable.

---

## Roadmap

- [x] **Authentication**: passwordless email codes, roles, protected routes
- [x] **Uploads and preview**: signed uploads, 3D viewer, automatic thumbnails
- [x] **Real-time collaboration**: WebSocket server, CRDT, presence, sharing
- [x] **Search and downloads**: full-text search, filters, licenses, free downloads
- [x] **Deployment and observability**: Docker, Vercel/Render config, Sentry, health checks
- [ ] Deploy a public instance
- [ ] Undo/redo in the scene editor
- [ ] Scale the collaboration server beyond one instance (shared pub/sub)

---

## Credits and license

Sample models in the screenshots are from the [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) and keep their original licenses (CC0, CC BY 4.0 and CC BY-NC 4.0); each one's page credits its author.

Code license: not chosen yet (add a `LICENSE` file). Each uploaded model carries its own Creative Commons license, shown on its page.
