import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { db } from "@/server/db";
import { storage } from "@/server/storage";

export const dynamic = "force-dynamic";

/**
 * Download the original model file. Published assets are free for everyone
 * (open source); drafts only for the owner, collaborators and admins.
 * Redirects to a 60-second signed URL with a download filename.
 */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await auth();
  const userId = session?.user?.id;
  const asset = await db.asset.findUnique({
    where: { id: params.id },
    select: {
      ownerId: true,
      published: true,
      uploadedAt: true,
      storagePath: true,
      fileName: true,
      title: true,
      collaborations: { where: { userId: userId ?? "" }, select: { id: true } },
    },
  });
  const isOwner = !!userId && asset?.ownerId === userId;
  const canDownload =
    asset?.storagePath &&
    asset.uploadedAt &&
    (asset.published || isOwner || asset.collaborations.length > 0 || session?.user?.role === "ADMIN");
  if (!asset || !canDownload) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const ext = asset.storagePath!.split(".").pop();
  const safeName =
    (asset.fileName ?? `${asset.title}.${ext}`).replace(/[^\w.\- ]+/g, "").trim() || `model.${ext}`;
  const { data, error } = await storage().createSignedUrl(asset.storagePath!, 60, { download: safeName });
  if (error || !data) return NextResponse.json({ error: "Download unavailable" }, { status: 502 });

  // Count downloads by others only.
  if (asset.published && !isOwner) {
    await db.asset.update({ where: { id: params.id }, data: { downloads: { increment: 1 } } });
  }
  return NextResponse.redirect(data.signedUrl, { status: 302 });
}
