import Image from "next/image";
import Link from "next/link";
import { VoxelCube } from "@/components/voxel-cube";
import { CATEGORIES, formatCount, LICENSES, type CategoryKey, type LicenseKey } from "@/lib/catalog";

export type AssetCardData = {
  id: string;
  title: string;
  ownerName: string;
  thumbUrl: string | null;
  category: CategoryKey | null;
  license: LicenseKey;
  downloads: number;
};

/** Deterministic fallback color so assets without a thumbnail still look distinct. */
function hue(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function AssetCard({ asset, priority = false }: { asset: AssetCardData; priority?: boolean }) {
  return (
    <article className="group relative">
      <div className="grid-dots hairline relative aspect-[4/3] overflow-hidden rounded-card bg-surface transition-colors duration-150 ease-out group-hover:border-muted/50">
        {asset.thumbUrl ? (
          <Image
            src={asset.thumbUrl}
            alt=""
            fill
            sizes="(min-width: 1120px) 280px, (min-width: 640px) 33vw, 50vw"
            priority={priority}
            className="object-contain p-3 transition-transform duration-300 ease-out group-hover:-translate-y-1"
          />
        ) : (
          <div className="grid h-full place-items-center">
            <VoxelCube
              color={`oklch(65% 0.13 ${hue(asset.id)})`}
              className="size-20 transition-transform duration-300 ease-out group-hover:-translate-y-1"
            />
          </div>
        )}
        {asset.category && (
          <span className="hairline absolute left-2 top-2 rounded-full bg-raised/90 px-2 py-0.5 text-xs text-muted backdrop-blur">
            {CATEGORIES[asset.category]}
          </span>
        )}
      </div>
      <div className="flex items-start justify-between gap-2 px-0.5 pt-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium leading-tight">
            {/* Stretched link: the whole card is clickable, one tab stop. */}
            <Link href={`/assets/${asset.id}`} className="after:absolute after:inset-0 after:content-['']">
              {asset.title}
            </Link>
          </h3>
          <p className="truncate text-xs text-muted">by {asset.ownerName}</p>
        </div>
        <div className="shrink-0 text-right">
          <span className="block font-mono text-[0.6875rem] text-muted">{LICENSES[asset.license].short}</span>
          <span className="block font-mono text-[0.6875rem] tabular-nums text-muted" title={`${asset.downloads} downloads`}>
            ↓ {formatCount(asset.downloads)}
          </span>
        </div>
      </div>
    </article>
  );
}
