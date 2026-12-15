import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import { blogLinkTarget } from "@/lib/blog/blogLinkTarget";

export interface LinkTargetOption {
  type: "page" | "category" | "product";
  id: string;
  label: string;
  href: string;
  subtitle?: string;
  imageUrl?: string | null;
  /** A built-in address (such as Blog) saved as a plain link, not as a database page. */
  fixed?: boolean;
}

/**
 * Escapes PostgREST filter special characters and ILIKE wildcards so user search input
 * is matched literally and cannot break `.or(...)` syntax.
 */
function sanitizeSearchPattern(raw: string): string {
  return raw
    .trim()
    .slice(0, 80)
    .replace(/[\\%_,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * GET /api/dashboard/stores/[id]/link-targets?q=&type=all|page|category|product
 * Returns ONLY live, publicly reachable targets (published pages, active categories with slug,
 * active non-hidden products) with server-side ILIKE search before LIMIT 20 so stores with
 * >100 items can always find any target.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const q = sanitizeSearchPattern(request.nextUrl.searchParams.get("q") || "");
    const typeFilter = (request.nextUrl.searchParams.get("type") || "all").toLowerCase();

    const wantPages = typeFilter === "all" || typeFilter === "page";
    const wantCategories = typeFilter === "all" || typeFilter === "category";
    const wantProducts = typeFilter === "all" || typeFilter === "product";

    const pagesQuery = wantPages
      ? (() => {
          let qb = access.admin
            .from("store_pages")
            .select("id, title, slug")
            .eq("store_id", storeId)
            .eq("is_published", true)
            .not("slug", "is", null)
            .neq("slug", "");
          if (q) {
            qb = qb.or(`title.ilike.%${q}%,slug.ilike.%${q}%`);
          }
          return qb.order("title").limit(20);
        })()
      : Promise.resolve({ data: [] });

    const categoriesQuery = wantCategories
      ? (() => {
          let qb = access.admin
            .from("categories")
            .select("id, name, slug, image_url, active")
            .eq("store_id", storeId)
            .or("active.is.null,active.eq.true")
            .not("slug", "is", null)
            .neq("slug", "");
          if (q) {
            qb = qb.or(`name.ilike.%${q}%,slug.ilike.%${q}%`);
          }
          return qb.order("name").limit(20);
        })()
      : Promise.resolve({ data: [] });

    const productsQuery = wantProducts
      ? (() => {
          let qb = access.admin
            .from("products")
            .select("id, name, handle, image_url, price, status, visibility, active")
            .eq("store_id", storeId)
            .eq("status", "active")
            .neq("visibility", "hidden");
          if (q) {
            qb = qb.or(`name.ilike.%${q}%,handle.ilike.%${q}%`);
          }
          return qb.order("name").limit(20);
        })()
      : Promise.resolve({ data: [] });

    const [pagesRes, catsRes, prodsRes] = await Promise.all([
      pagesQuery,
      categoriesQuery,
      productsQuery,
    ]);

    const blogTarget = wantPages ? blogLinkTarget(access.store.current_plan_name, q) : null;

    const pages: LinkTargetOption[] = (
      (pagesRes.data ?? []) as Array<{ id: string; title: string; slug: string }>
    )
      .filter((p) => Boolean(p.slug?.trim()))
      .map((p) => {
        const slug = p.slug.trim();
        return {
          type: "page",
          id: p.id,
          label: p.title,
          href: `/pages/${slug}`,
          subtitle: `/pages/${slug}`,
        };
      });

    const categories: LinkTargetOption[] = (
      (catsRes.data ?? []) as Array<{
        id: string;
        name: string;
        slug?: string | null;
        image_url?: string | null;
        active?: boolean | null;
      }>
    )
      .filter((c) => c.active !== false && Boolean(c.slug?.trim()))
      .map((c) => {
        const slug = c.slug!.trim();
        return {
          type: "category",
          id: c.id,
          label: c.name,
          href: `/collections/${slug}`,
          subtitle: `/collections/${slug}`,
          imageUrl: c.image_url ?? null,
        };
      });

    const products: LinkTargetOption[] = (
      (prodsRes.data ?? []) as Array<{
        id: string;
        name: string;
        handle?: string | null;
        image_url?: string | null;
        price?: number | null;
      }>
    ).map((p) => ({
      type: "product",
      id: p.id,
      label: p.name,
      href: `/product/${p.handle || p.id}`,
      subtitle: `/product/${p.handle || p.id}`,
      imageUrl: p.image_url ?? null,
    }));

    return NextResponse.json({ pages: blogTarget ? [blogTarget, ...pages] : pages, categories, products });
  } catch (err: unknown) {
    console.error("[dashboard/link-targets GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to load link options" },
      { status: 500 }
    );
  }
}
