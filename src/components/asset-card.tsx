import { VoxelCube } from "@/components/voxel-cube";

export type Asset = {
  id: string;
  title: string;
  author: string;
  price: number;
  tag: string;
  color: string;
};

export function AssetCard({ asset }: { asset: Asset }) {
  return (
    <article className="group hairline overflow-hidden rounded-card bg-raised transition-colors duration-150 ease-out hover:border-muted/50">
      <div className="grid-dots relative grid aspect-[4/3] place-items-center bg-surface">
        <VoxelCube
          color={asset.color}
          className="size-24 transition-transform duration-300 ease-out group-hover:-translate-y-1"
        />
        <span className="hairline absolute left-2 top-2 rounded-full bg-raised px-2 py-0.5 text-xs text-muted">
          {asset.tag}
        </span>
      </div>
      <div className="flex items-start justify-between gap-2 p-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium leading-tight">
            {asset.title}
          </h3>
          <p className="truncate text-xs text-muted">by {asset.author}</p>
        </div>
        <span className="font-mono text-xs tabular-nums">
          {asset.price === 0 ? "Free" : `$${asset.price}`}
        </span>
      </div>
    </article>
  );
}
