type Props = {
  /** Any CSS color. Faces are shaded from it with color-mix. */
  color: string;
  className?: string;
};

/** Isometric cube drawn as SVG. Placeholder preview until real GLTF assets exist. */
export function VoxelCube({ color, className }: Props) {
  const top = `color-mix(in oklch, ${color}, white 35%)`;
  const left = color;
  const right = `color-mix(in oklch, ${color}, black 30%)`;
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      role="img"
      aria-label="Voxel cube preview"
    >
      <polygon points="50,10 90,30 50,50 10,30" fill={top} />
      <polygon points="10,30 50,50 50,92 10,72" fill={left} />
      <polygon points="90,30 50,50 50,92 90,72" fill={right} />
    </svg>
  );
}
