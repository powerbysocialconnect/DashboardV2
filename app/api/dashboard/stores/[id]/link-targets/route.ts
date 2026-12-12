import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";

export interface LinkTargetOption {
  type: "page" | "category" | "product";
  id: string;
  label: string;
  href: string;
  subtitle?: string;
  imageUrl?: string | null;
}

/**
 * GET /api/dashboard/stores/[id]/link-targets?q=&type=all|page|category|product
 * Returns ONLY live, publicly reachable targets (published pages, active categories with slug,
 * active non-hidden products) so owners never create dead links in menus or theme sections.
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

    const q = (request.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
    const typeFilter = (request.nextUrl.searchParams.get("type") || "all").toLowerCase();

    const wantPages = typeFilter === "all" || typeFilter === "page";
    const wantCategories = typeFilter === "all" || typeFilter === "category";
    const wantProducts = typeFilter === "all" || typeFilter === "product";

    const [pagesRes, catsRes, prodsRes] = await Promise.all([
      wantPages
        ? access.admin
            .from("store_pages")
            .select("id, title, slug")
            .eq("store_id", storeId)
            .eq("is_published", true)
            .order("title")
            .limit(100)
        : Promise.resolve({ data: [] }),
      wantCategories
        ? access.admin
            .from("categories")
            .select("id, name, slug, image_url, active")
            .eq("store_id", storeId)
            .order("name")
            .limit(100)
        : Promise.resolve({ data: [] }),
      wantProducts
        ? access.admin
            .from("products")
            .select("id, name, handle, image_url, price, status, visibility, active")
            .eq("store_id", storeId)
            .eq("status", "active")
            .neq("visibility", "hidden")
            .order("name")
            .limit(100)
        : Promise.resolve({ data: [] }),
    ]);

    const matchesQuery = (text: string, extra?: string | null) => {
      if (!q) return true;
      return text.toLowerCase().includes(q) || (extra ? extra.toLowerCase().includes(q) : false);
    };

    const pages: LinkTargetOption[] = (
      (pagesRes.data ?? []) as Array<{ id: string; title: string; slug: string }>
    )
      .filter((p) => Boolean(p.slug) && matchesQuery(p.title, p.slug))
      .slice(0, 20)
      .map((p) => ({
        type: "page",
        id: p.id,
        label: p.title,
        href: `/pages/${p.slug}`,
        subtitle: `/pages/${p.slug}`,
      }));

    const categories: LinkTargetOption[] = (
      (catsRes.data ?? []) as Array<{
        id: string;
        name: string;
        slug?: string | null;
        image_url?: string | null;
        active?: boolean | null;
      }>
    )
      .filter((c) => c.active !== false && Boolean(c.slug?.trim()) && matchesQuery(c.name, c.slug))
      .slice(0, 20)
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
    )
      .filter((p) => matchesQuery(p.name, p.handle))
      .slice(0, 20)
      .map((p) => ({
        type: "product",
        id: p.id,
        label: p.name,
        href: `/product/${p.handle || p.id}`,
        subtitle: `/product/${p.handle || p.id}`,
        imageUrl: p.image_url ?? null,
      }));

    return NextResponse.json({ pages, categories, products });
  } catch (err: unknown) {
    console.error("[dashboard/link-targets GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to load link options" },
      { status: 500 }
    );
  }
}
