import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { MyAssets } from "@/components/my-assets";
import { MyScenes } from "@/components/my-scenes";
import { Button } from "@/components/ui/button";
import { UploadZone } from "@/components/upload-zone";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/dashboard");

  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex h-12 max-w-page items-center justify-between px-4">
          <Link href="/" className="text-sm font-medium tracking-tight">
            VoxelMarket
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-muted sm:inline">
              {session.user.email}
            </span>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <Button size="sm" variant="secondary">
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-page px-4 py-8">
        <h1 className="text-xl font-medium leading-tight tracking-tight">Your assets</h1>
        <p className="mt-1 text-xs text-muted">
          Upload a model, preview it, then publish it to the open library.
        </p>

        <section className="mt-6" aria-label="Upload">
          <UploadZone />
        </section>

        <section className="mt-8" aria-labelledby="scenes">
          <h2 id="scenes" className="mb-2 text-base font-medium">
            Scenes
          </h2>
          <MyScenes userId={session.user.id} />
        </section>

        <section className="mt-8" aria-labelledby="library">
          <h2 id="library" className="mb-2 text-base font-medium">
            Library
          </h2>
          <MyAssets />
        </section>
      </main>
    </>
  );
}
