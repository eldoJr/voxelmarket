import Link from "next/link";
import { auth } from "@/auth";
import { ButtonLink } from "@/components/ui/button";

const links = [
  { href: "/explore", label: "Explore" },
  { href: "/#collaborate", label: "Collaborate" },
  { href: "/dashboard", label: "Upload" },
];

export async function SiteHeader() {
  const session = await auth();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-12 max-w-page items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 text-sm font-medium tracking-tight">
            <span
              aria-hidden
              className="size-4 rounded-[3px] bg-accent [clip-path:polygon(50%_0,100%_25%,100%_75%,50%_100%,0_75%,0_25%)]"
            />
            VoxelMarket
          </Link>
          <nav aria-label="Primary" className="hidden gap-1 sm:flex">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-control px-2 py-1 text-sm text-muted transition-colors duration-150 hover:text-foreground"
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          {session?.user ? (
            <ButtonLink href="/dashboard" variant="secondary">
              Dashboard
            </ButtonLink>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost">
                Sign in
              </ButtonLink>
              <ButtonLink href="/login">Get started</ButtonLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
