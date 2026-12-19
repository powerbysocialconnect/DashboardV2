import { NextRequest, NextResponse } from "next/server";
import { storeApiAccess } from "@/lib/portfolio/apiAccess";
import { loadPostPool, loadPostsByIds } from "@/lib/blog/loadPosts";

type Props = { params: Promise<{ id: string }> };

/**
 * The website's published posts, for the "Choose posts" picker in the editor. Only posts that are
 * public (published, or scheduled and due) are listed, never drafts. `ids` adds posts the owner
 * already chose that are older than the newest 100.
 */
export async function GET(request: NextRequest, props: Props) {
  const { id } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const ids = (request.nextUrl.searchParams.get("ids") || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12);
  const [pool, extra] = await Promise.all([loadPostPool(access.admin, id, 100), loadPostsByIds(access.admin, id, ids)]);
  const seen = new Set(pool.map((p) => p.id));
  const posts = [...pool, ...extra.filter((p) => !seen.has(p.id))].map((p) => ({
    id: p.id,
    title: p.title,
    coverUrl: p.coverUrl,
    publishedAt: p.publishedAt,
    category: p.category?.name ?? "",
  }));
  return NextResponse.json({ posts });
}
