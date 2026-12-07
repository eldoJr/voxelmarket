import Link from "next/link";
import { AssetCard } from "@/components/asset-card";
import { SiteHeader } from "@/components/site-header";
import { ButtonLink } from "@/components/ui/button";
import { VoxelCube } from "@/components/voxel-cube";
import { CATEGORIES, CATEGORY_KEYS } from "@/lib/catalog";
import { createCaller } from "@/server/routers/_app";
import { createTRPCContext } from "@/server/trpc";

const steps = [
  { n: "01", title: "Upload", body: "Drop a GLB. It is stored, previewed and thumbnailed in seconds." },
  { n: "02", title: "Co-edit", body: "Open a scene, invite a teammate, move and scale objects together, live." },
  { n: "03", title: "Share", body: "Publish under a Creative Commons license. Anyone can download it, free." },
];

export default async function Home() {
  const caller = createCaller(await createTRPCContext());
  const trending = await caller.asset.search({ sort: "popular", limit: 8 });

  return (
    <>
      <SiteHeader />
      <main>
        <section className="mx-auto grid max-w-page items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div className="max-w-prose">
            <p className="mb-3 font-mono text-xs text-muted">Open-source 3D assets</p>
            <h1 className="text-2xl font-medium leading-tight tracking-tight">
              Find, preview and build with free 3D models, together.
            </h1>
            <p className="mt-3 text-sm text-muted">
              Browse Creative Commons models from independent artists, then open a shared scene and
              edit it live with your team. Nothing to install, nothing to pay.
            </p>
            <div className="mt-6 flex gap-2">
              <ButtonLink href="/explore">Explore assets</ButtonLink>
              <ButtonLink href="/dashboard" variant="secondary">
                Start a scene
              </ButtonLink>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              {CATEGORY_KEYS.slice(0, 6).map((c) => (
                <li key={c}>
                  <Link href={`/explore?category=${c}`} className="hover:text-foreground">
                    {CATEGORIES[c]}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div
            aria-hidden
            className="grid-dots hairline relative grid aspect-[4/3] place-items-center overflow-hidden rounded-card bg-surface"
          >
            <VoxelCube color="var(--accent)" className="size-40 animate-[float_6s_ease-in-out_infinite]" />
          </div>
        </section>

        <section id="explore" className="mx-auto max-w-page px-4 py-12" aria-labelledby="trending">
          <div className="mb-4 flex items-end justify-between">
            <h2 id="trending" className="text-base font-medium">
              Trending
            </h2>
            <Link href="/explore" className="text-xs text-muted hover:text-foreground">
              View all
            </Link>
          </div>
          {trending.items.length === 0 ? (
            <div className="grid-dots hairline grid place-items-center rounded-card bg-surface px-4 py-14 text-center">
              <p className="text-sm font-medium">The catalog is empty</p>
              <p className="mt-1 text-xs text-muted">
                <Link href="/dashboard" className="underline">
                  Upload and publish
                </Link>{" "}
                the first model.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(11.25rem,1fr))]">
              {trending.items.map((a, i) => (
                <li key={a.id}>
                  {/* The first card can be the largest image in view; load it first. */}
                  <AssetCard asset={a} priority={i === 0} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section id="collaborate" className="mx-auto max-w-page px-4 py-12" aria-labelledby="how">
          <h2 id="how" className="mb-4 text-base font-medium">
            How it works
          </h2>
          <ol className="grid gap-3 md:grid-cols-3">
            {steps.map((s) => (
              <li key={s.n} className="hairline rounded-card bg-raised p-3">
                <span className="font-mono text-xs text-muted">{s.n}</span>
                <h3 className="mt-2 text-sm font-medium">{s.title}</h3>
                <p className="mt-1 text-xs text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="mt-12 border-t border-line py-6 text-xs text-muted">
        <div className="mx-auto flex max-w-page items-center justify-between px-4">
          <span>© 2026 VoxelMarket · Open source</span>
          <span className="font-mono">v0.1</span>
        </div>
      </footer>
    </>
  );
}
