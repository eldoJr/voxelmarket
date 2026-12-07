import { AssetCard, type Asset } from "@/components/asset-card";
import { SiteHeader } from "@/components/site-header";
import { ButtonLink } from "@/components/ui/button";
import { VoxelCube } from "@/components/voxel-cube";

const assets: Asset[] = [
  { id: "1", title: "Low-poly Pine Set", author: "mira.k", price: 12, tag: "Nature", color: "oklch(65% 0.15 150)" },
  { id: "2", title: "Neon Street Props", author: "dotgrid", price: 24, tag: "Sci-fi", color: "oklch(62% 0.22 330)" },
  { id: "3", title: "Modular Dungeon Kit", author: "okaro", price: 18, tag: "Fantasy", color: "oklch(60% 0.12 60)" },
  { id: "4", title: "Voxel Characters", author: "pixelforge", price: 0, tag: "Characters", color: "oklch(65% 0.16 240)" },
  { id: "5", title: "Desert Ruins", author: "sandbox", price: 15, tag: "Environment", color: "oklch(72% 0.12 80)" },
  { id: "6", title: "Cozy Interior Pack", author: "hallow", price: 20, tag: "Interior", color: "oklch(66% 0.14 20)" },
  { id: "7", title: "Mech Parts Library", author: "ironleaf", price: 32, tag: "Sci-fi", color: "oklch(58% 0.04 260)" },
  { id: "8", title: "Ocean Creatures", author: "tidal", price: 9, tag: "Nature", color: "oklch(68% 0.13 200)" },
];

const steps = [
  { n: "01", title: "Upload", body: "Drop a GLTF. It is stored and previewed in seconds." },
  { n: "02", title: "Co-edit", body: "Invite a teammate. Move, rotate and scale together, live." },
  { n: "03", title: "Sell", body: "Publish to the marketplace and get paid per download." },
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="mx-auto grid max-w-page items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div className="max-w-prose">
            <p className="mb-3 font-mono text-xs text-muted">
              3D asset marketplace
            </p>
            <h1 className="text-2xl font-medium leading-tight tracking-tight">
              Find, preview and build with 3D assets, together.
            </h1>
            <p className="mt-3 text-sm text-muted">
              Browse models from independent artists, then open a shared scene
              and edit it live with your team. No installs.
            </p>
            <div className="mt-6 flex gap-2">
              <ButtonLink href="#explore">Explore assets</ButtonLink>
              <ButtonLink href="/login" variant="secondary">
                Start a scene
              </ButtonLink>
            </div>
          </div>
          <div
            aria-hidden
            className="grid-dots hairline relative grid aspect-[4/3] place-items-center overflow-hidden rounded-card bg-surface"
          >
            <VoxelCube
              color="var(--accent)"
              className="size-40 animate-[float_6s_ease-in-out_infinite]"
            />
          </div>
        </section>

        <section id="explore" className="mx-auto max-w-page px-4 py-12">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-base font-medium">Trending assets</h2>
            <a href="#" className="text-xs text-muted hover:text-foreground">
              View all
            </a>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(11.25rem,1fr))] gap-3">
            {assets.map((a) => (
              <AssetCard key={a.id} asset={a} />
            ))}
          </div>
        </section>

        <section id="collaborate" className="mx-auto max-w-page px-4 py-12">
          <h2 className="mb-4 text-base font-medium">How it works</h2>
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

      <footer
        id="pricing"
        className="mt-12 border-t border-line py-6 text-xs text-muted"
      >
        <div className="mx-auto flex max-w-page items-center justify-between px-4">
          <span>© 2026 VoxelMarket</span>
          <span className="font-mono">v0.1</span>
        </div>
      </footer>
    </>
  );
}
