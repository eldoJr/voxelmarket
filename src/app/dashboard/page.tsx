import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/dashboard");

  return (
    <main className="mx-auto max-w-page px-4 py-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-medium leading-tight tracking-tight">
            Dashboard
          </h1>
          <p className="text-xs text-muted">
            {session.user.email} · <span className="font-mono">{session.user.role}</span>
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/" });
          }}
        >
          <Button variant="secondary">Sign out</Button>
        </form>
      </div>
      <p className="mt-8 text-sm text-muted">
        Your assets will appear here once uploads are built.
      </p>
    </main>
  );
}
