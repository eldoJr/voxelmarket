import { Category, License } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";
import { AssetCard } from "@/components/asset-card";
import { ExploreSearch } from "@/components/explore-search";
import { SiteHeader } from "@/components/site-header";
import { CATEGORIES, CATEGORY_KEYS, LICENSE_KEYS, LICENSES } from "@/lib/catalog";
import { createCaller } from "@/server/routers/_app";
import { createTRPCContext } from "@/server/trpc";

export const metadata: Metadata = {
  title: "Explore",
  description: "Search free, open-source 3D models by category, tag and license.",
};

type Params = { q?: string; category?: string; tag?: string | string[]; license?: string; sort?: string; page?: string };
const SORTS = [
  { id: "relevance", label: "Best match" },
  { id: "popular", label: "Popular" },
  { id: "newest", label: "Newest" },
] as const;

function parse(sp: Params) {
  const tags = (Array.isArray(sp.tag) ? sp.tag : sp.tag ? [sp.tag] : []).slice(0, 5);
  const category = sp.category && sp.category in Category ? (sp.category as Category) : undefined;
  const license = sp.license && sp.license in License ? (sp.license as License) : undefined;
  const sort = SORTS.some((s) => s.id === sp.sort) ? (sp.sort as (typeof SORTS)[number]["id"]) : "relevance";
  const page = Math.min(200, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  return { q: (sp.q ?? "").slice(0, 100), tags, category, license, sort, page };
}

/** Builds an /explore URL from the current filters with some changed. */
function hrefWith(cur: ReturnType<typeof parse>, patch: Partial<ReturnType<typeof parse>>) {
  const next = { ...cur, page: 1, ...patch };
  const p = new URLSearchParams();
  if (next.q) p.set("q", next.q);
  if (next.category) p.set("category", next.category);
  next.tags.forEach((t) => p.append("tag", t));
  if (next.license) p.set("license", next.license);
  if (next.sort !== "relevance") p.set("sort", next.sort);
  if (next.page > 1) p.set("page", String(next.page));
  const s = p.toString();
  return s ? `/explore?${s}` : "/explore";
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active || undefined}
      className="hairline inline-flex h-7 items-center whitespace-nowrap rounded-full px-2.5 text-xs text-muted transition-colors duration-150 hover:text-foreground aria-[current]:border-foreground aria-[current]:bg-foreground aria-[current]:text-background"
    >
      {children}
    </Link>
  );
}

export default async function ExplorePage({ searchParams }: { searchParams: Params }) {
  const f = parse(searchParams);
  const caller = createCaller(await createTRPCContext());
  const [result, popularTags] = await Promise.all([
    caller.asset.search({ q: f.q, category: f.category, tags: f.tags, license: f.license, sort: f.sort, page: f.page }),
    caller.asset.popularTags(),
  ]);
  const hasFilters = !!(f.q || f.category || f.license || f.tags.length);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-page px-4 py-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-xl font-medium leading-tight tracking-tight">Explore</h1>
            <p className="mt-1 text-xs text-muted">Free, open-source 3D models. Preview in the browser, download in one click.</p>
          </div>
          <div className="w-full md:w-80">
            <ExploreSearch />
          </div>
        </div>

        <nav aria-label="Categories" className="-mx-4 mt-6 overflow-x-auto px-4 [scrollbar-width:none]">
          <ul className="flex gap-1.5">
            <li>
              <Chip href={hrefWith(f, { category: undefined })} active={!f.category}>
                All
              </Chip>
            </li>
            {CATEGORY_KEYS.map((c) => (
              <li key={c}>
                <Chip href={hrefWith(f, { category: f.category === c ? undefined : c })} active={f.category === c}>
                  {CATEGORIES[c]}
                </Chip>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-6 grid gap-8 lg:grid-cols-[11rem_1fr]">
          <aside className="space-y-6 text-xs" aria-label="Filters">
            <section aria-labelledby="f-license">
              <h2 id="f-license" className="mb-2 font-medium">
                License
              </h2>
              <ul className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-0.5">
                {LICENSE_KEYS.map((l) => (
                  <li key={l}>
                    <Link
                      href={hrefWith(f, { license: f.license === l ? undefined : l })}
                      scroll={false}
                      aria-current={f.license === l || undefined}
                      title={LICENSES[l].summary}
                      className="flex h-7 items-center gap-2 rounded-control px-2 text-muted hover:bg-surface hover:text-foreground aria-[current]:bg-surface aria-[current]:text-foreground lg:-mx-2"
                    >
                      <span
                        aria-hidden
                        className={`size-3 rounded-[3px] border ${f.license === l ? "border-accent bg-accent" : "border-line"}`}
                      />
                      {LICENSES[l].short}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            {popularTags.length > 0 && (
              <section aria-labelledby="f-tags">
                <h2 id="f-tags" className="mb-2 font-medium">
                  Tags
                </h2>
                <ul className="flex flex-wrap gap-1">
                  {popularTags.map(({ tag }) => {
                    const on = f.tags.includes(tag);
                    return (
                      <li key={tag}>
                        <Chip
                          href={hrefWith(f, { tags: on ? f.tags.filter((t) => t !== tag) : [...f.tags, tag].slice(0, 5) })}
                          active={on}
                        >
                          #{tag}
                        </Chip>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </aside>

          <section aria-labelledby="results-heading">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="results-heading" className="text-xs text-muted" aria-live="polite">
                {result.total === 0 ? "No results" : `${result.total} ${result.total === 1 ? "asset" : "assets"}`}
                {hasFilters && (
                  <Link href="/explore" scroll={false} className="ml-2 underline hover:text-foreground">
                    Clear filters
                  </Link>
                )}
              </h2>
              <nav aria-label="Sort" className="flex gap-0.5 text-xs">
                {SORTS.filter((s) => s.id !== "relevance" || f.q).map((s) => (
                  <Link
                    key={s.id}
                    href={hrefWith(f, { sort: s.id })}
                    scroll={false}
                    aria-current={f.sort === s.id || (!f.q && f.sort === "relevance" && s.id === "popular") || undefined}
                    className="rounded-control px-2 py-1 text-muted hover:text-foreground aria-[current]:bg-surface aria-[current]:text-foreground"
                  >
                    {s.label}
                  </Link>
                ))}
              </nav>
            </div>

            {result.items.length === 0 ? (
              <div className="grid-dots hairline grid place-items-center rounded-card bg-surface px-4 py-16 text-center">
                <p className="text-sm font-medium">Nothing matches yet</p>
                <p className="mt-1 text-xs text-muted">
                  Try fewer filters, or{" "}
                  <Link href="/dashboard" className="underline">
                    upload the first one
                  </Link>
                  .
                </p>
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(11.25rem,1fr))]">
                {result.items.map((a) => (
                  <li key={a.id}>
                    <AssetCard asset={a} />
                  </li>
                ))}
              </ul>
            )}

            {result.pages > 1 && (
              <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3 text-xs">
                {f.page > 1 ? (
                  <Link href={hrefWith(f, { page: f.page - 1 })} className="text-muted hover:text-foreground" rel="prev">
                    ← Previous
                  </Link>
                ) : (
                  <span className="text-muted/40">← Previous</span>
                )}
                <span className="font-mono tabular-nums text-muted">
                  {f.page} / {result.pages}
                </span>
                {f.page < result.pages ? (
                  <Link href={hrefWith(f, { page: f.page + 1 })} className="text-muted hover:text-foreground" rel="next">
                    Next →
                  </Link>
                ) : (
                  <span className="text-muted/40">Next →</span>
                )}
              </nav>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
