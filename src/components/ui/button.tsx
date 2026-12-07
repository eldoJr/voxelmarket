import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium transition-colors duration-150 ease-out disabled:pointer-events-none disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:brightness-110",
  secondary: "hairline bg-raised text-foreground hover:bg-surface",
  ghost: "text-muted hover:bg-surface hover:text-foreground",
};

const sizes: Record<Size, string> = {
  sm: "h-7 px-3 text-xs",
  md: "h-8 px-3 text-sm",
};

type Props = { variant?: Variant; size?: Size };

export function buttonClass({ variant = "primary", size = "md" }: Props = {}) {
  return `${base} ${variants[variant]} ${sizes[size]}`;
}

export function Button({
  variant,
  size,
  className = "",
  ...props
}: Props & ComponentProps<"button">) {
  return (
    <button
      className={`${buttonClass({ variant, size })} ${className}`}
      {...props}
    />
  );
}

export function ButtonLink({
  variant,
  size,
  className = "",
  ...props
}: Props & ComponentProps<typeof Link>) {
  return (
    <Link
      className={`${buttonClass({ variant, size })} ${className}`}
      {...props}
    />
  );
}
