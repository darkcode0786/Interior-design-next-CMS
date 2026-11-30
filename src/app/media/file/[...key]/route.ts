import { and, eq } from "drizzle-orm";
import { withContext } from "@/db/client";
import { mediaAssets } from "@/db/schema";
import { getObject } from "@/lib/storage";
import { isUuid } from "@/lib/safe-url";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ key: string[] }> }) {
  const key = (await context.params).key.join("/");
  const [websiteId] = key.split("/");
  if (!isUuid(websiteId) || key.includes("..")) return new Response("Not found", { status: 404 });
  const asset = await withContext({ publicRead: true, websiteId }, async (db) => {
    const [row] = await db.select().from(mediaAssets).where(and(
      eq(mediaAssets.websiteId, websiteId),
      eq(mediaAssets.storageKey, key),
    )).limit(1);
    return row ?? null;
  });
  if (!asset) return new Response("Not found", { status: 404 });
  const body = await getObject(asset.storageKey);
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": asset.mimeType,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
