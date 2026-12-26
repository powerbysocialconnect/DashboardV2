import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { planHasBlog } from "@/lib/blog/plan";
import { bookingLinkTarget, readBookingsLive } from "@/lib/bookings/live";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { isStallStore } from "@/lib/stalls/plans";
import { productPath } from "@/lib/products/handle";
import { mergeBuiltInAndCustomPages } from "@/lib/themes/linkValue";

export interface LinkTargetOption {
  type: "page" | "category" | "product" | "post";
  id: string;
  label: string;
  href: string;
  subtitle?: string;
  hint?: string;
  imageUrl?: string | null;
  /** A built-in address (such as Home, Shop all, Blog, Contact) saved without a DB row id. */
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

function matchesSearch(q: string, ...fields: Array<string | undefined | null>): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return fields.some((f) => typeof f === "string" && f.toLowerCase().includes(needle));
}

function builtInPages(
  isWebsite: boolean,
  showBuiltInBlog: boolean,
  showBuiltInBooking: boolean,
  q: string
): Array<LinkTargetOption & { type: "page" }> {
  const bookingChoice = bookingLinkTarget(showBuiltInBooking, q);
  const candidates: Array<LinkTargetOption & { type: "page" }> = [
    {
      type: "page",
      id: "builtin:home",
      label: "Home",
      href: "/",
      subtitle: "/",
      fixed: true,
    },
    ...(!isWebsite
      ? [
          {
            type: "page" as const,
            id: "builtin:shop-all",
            label: "Shop all",
            href: "/collections/all",
            subtitle: "/collections/all",
            fixed: true,
          },
        ]
      : []),
    ...(showBuiltInBlog
      ? [
          {
            type: "page" as const,
            id: "builtin:blog",
            label: "Blog",
            href: "/blog",
            subtitle: "/blog",
            fixed: true,
          },
        ]
      : []),
    ...(bookingChoice ? [bookingChoice] : []),
  ];
  return candidates.filter((c) => matchesSearch(q, c.label, c.href));
}

/**
 * GET /api/dashboard/stores/[id]/link-targets?q=&type=all|page|category|product|post
 * Returns ONLY live, publicly reachable targets (built-in pages, published custom pages,
 * active categories with slug, active visible products, and published blog posts on plans
 * with the blog) with server-side ILIKE search.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const q = sanitizeSearchPattern(request.nextUrl.searchParams.get("q") || "");
    const typeFilter = (request.nextUrl.searchParams.get("type") || "all").toLowerCase();
    const checkType = (request.nextUrl.searchParams.get("checkType") || "").toLowerCase();
    const checkId = (request.nextUrl.searchParams.get("checkId") || "").trim().slice(0, 120);
    const checkHref = (request.nextUrl.searchParams.get("checkHref") || "").trim().slice(0, 300);

    const isWebsite = isSiteModeStore(access.store);
    const isStall = isStallStore(access.store);
    const hasBlog = !isStall && planHasBlog(access.store.current_plan_name);

    const wantPages = !isStall && (typeFilter === "all" || typeFilter === "page");
    const wantCategories = !isWebsite && (typeFilter === "all" || typeFilter === "category");
    const wantProducts = !isWebsite && (typeFilter === "all" || typeFilter === "product");
    const wantPosts = hasBlog && (typeFilter === "all" || typeFilter === "post");

    const nowIso = new Date().toISOString();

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
          return qb.order("title").limit(50);
        })()
      : Promise.resolve({ data: [] });

    const categoriesQuery = wantCategories
      ? (() => {
          let qb = access.admin
            .from("categories")
            .select("id, name, slug, image_url, active, parent_id, parent_name, sort_order")
            .eq("store_id", storeId)
            .not("slug", "is", null)
            .neq("slug", "");
          if (q) {
            qb = qb.or(`name.ilike.%${q}%,slug.ilike.%${q}%`);
          }
          return qb.order("sort_order", { ascending: true }).order("name").limit(100);
        })()
      : Promise.resolve({ data: [] });

    const productsQuery = wantProducts
      ? (() => {
          let qb = access.admin
            .from("products")
            .select("id, name, handle, image_url, price, status, visibility, active")
            .eq("store_id", storeId)
            .eq("active", true)
            .eq("status", "active")
            .neq("visibility", "hidden");
          if (q) {
            qb = qb.or(`name.ilike.%${q}%,handle.ilike.%${q}%`);
          }
          return qb.order("name").limit(30);
        })()
      : Promise.resolve({ data: [] });

    const postsQuery = wantPosts
      ? (() => {
          let qb = access.admin
            .from("blog_posts")
            .select("id, title, slug, cover_url, status, published_at")
            .eq("store_id", storeId)
            .in("status", ["published", "scheduled"])
            .not("published_at", "is", null)
            .lte("published_at", nowIso)
            .not("slug", "is", null)
            .neq("slug", "");
          if (q) {
            qb = qb.or(`title.ilike.%${q}%,slug.ilike.%${q}%`);
          }
          return qb.order("published_at", { ascending: false }).limit(30);
        })()
      : Promise.resolve({ data: [] });

    const blogAvailabilityQuery =
      wantPages && hasBlog
        ? isWebsite
          ? access.admin
              .from("store_pages")
              .select("is_published")
              .eq("store_id", storeId)
              .eq("slug", "blog")
              .maybeSingle()
          : access.admin
              .from("blog_posts")
              .select("id")
              .eq("store_id", storeId)
              .in("status", ["published", "scheduled"])
              .not("published_at", "is", null)
              .lte("published_at", nowIso)
              .not("slug", "is", null)
              .neq("slug", "")
              .limit(1)
        : Promise.resolve({ data: null });

    const checkedTargetQuery: Promise<{ found: boolean; target?: LinkTargetOption } | null> =
      isStall && !q && (checkType === "category" || checkType === "product") && (checkId || checkHref)
        ? (async () => {
            if (checkType === "category") {
              const catSlugOrId =
                checkId ||
                (() => {
                  const m = checkHref.match(/[?&]cat=([^&#]+)/i);
                  return m ? decodeURIComponent(m[1]).trim() : "";
                })();
              if (!catSlugOrId) return { found: false };
              const safe = sanitizeSearchPattern(catSlugOrId);
              if (!safe) return { found: false };
              const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(safe);
              let qb = access.admin
                .from("categories")
                .select("id, name, slug, image_url, active")
                .eq("store_id", storeId)
                .not("slug", "is", null)
                .neq("slug", "");
              qb = isUuid ? qb.eq("id", safe) : qb.eq("slug", safe);
              const { data } = await qb.maybeSingle();
              if (!data || data.active === false || !data.slug?.trim()) return { found: false };
              const slug = data.slug.trim();
              return {
                found: true,
                target: {
                  type: "category",
                  id: data.id,
                  label: data.name,
                  href: `/shop?cat=${encodeURIComponent(data.id)}`,
                  subtitle: `/shop?cat=${slug}`,
                  imageUrl: data.image_url ?? null,
                },
              };
            }
            const handleMatch = checkHref.match(/^\/(?:product|products)\/([^/?#]+)/i);
            const prodHandle = handleMatch ? decodeURIComponent(handleMatch[1]).trim() : "";
            const key = checkId || prodHandle;
            if (!key) return { found: false };
            const safe = sanitizeSearchPattern(key);
            if (!safe) return { found: false };
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(safe);
            let qb = access.admin
              .from("products")
              .select("id, name, handle, image_url")
              .eq("store_id", storeId)
              .eq("active", true)
              .eq("status", "active")
              .neq("visibility", "hidden");
            qb = isUuid ? qb.eq("id", safe) : qb.eq("handle", safe);
            const { data } = await qb.maybeSingle();
            if (!data) return { found: false };
            const href = productPath({ id: data.id, handle: data.handle });
            return {
              found: true,
              target: {
                type: "product",
                id: data.id,
                label: data.name,
                href,
                subtitle: href,
                imageUrl: data.image_url ?? null,
              },
            };
          })()
        : Promise.resolve(null);

    const bookingsLiveQuery = wantPages
      ? readBookingsLive(access.admin, access.store.id)
      : Promise.resolve(false);

    const [pagesRes, catsRes, prodsRes, postsRes, blogAvailRes, bookingsLive, checkedTarget] = await Promise.all([
      pagesQuery,
      categoriesQuery,
      productsQuery,
      postsQuery,
      blogAvailabilityQuery,
      bookingsLiveQuery,
      checkedTargetQuery,
    ]);

    const showBuiltInBlog = (() => {
      if (!wantPages || !hasBlog) return false;
      if (isWebsite) {
        const row = blogAvailRes.data as { is_published?: boolean | null } | null;
        // Matches lib/blog/blogRoute.ts blogIsOpen: if a Blog page row exists and is hidden, /blog 404s.
        return !row || row.is_published !== false;
      }
      // Matches app/store/[subdomain]/blog/page.tsx: a shop with zero published posts 404s on /blog.
      const rows = (blogAvailRes.data ?? []) as Array<{ id: string }>;
      return rows.length > 0;
    })();

    const rawCustomPages = (pagesRes.data ?? []) as Array<{ id: string; title: string; slug: string }>;
    const pages: LinkTargetOption[] = isStall
      ? typeFilter === "all"
        ? [
            {
              type: "page" as const,
              id: "builtin:shop-all",
              label: "All products",
              href: "/shop",
              subtitle: "/shop",
              fixed: true,
            },
          ].filter((c) => matchesSearch(q, c.label, c.href))
        : []
      : wantPages
      ? mergeBuiltInAndCustomPages(builtInPages(isWebsite, showBuiltInBlog, bookingsLive, q), rawCustomPages, {
          hasBlog: showBuiltInBlog,
        })
      : [];

    const rawCategories = (
      (catsRes.data ?? []) as Array<{
        id: string;
        name: string;
        slug?: string | null;
        image_url?: string | null;
        active?: boolean | null;
        parent_id?: string | null;
        parent_name?: string | null;
        sort_order?: number | null;
      }>
    ).filter((c) => c.active !== false && Boolean(c.slug?.trim()));

    const orderedCategories = (() => {
      if (!isStall) return rawCategories.slice(0, 30).map((c) => ({ cat: c, isChild: false }));
      const parents = rawCategories.filter((c) => !c.parent_id);
      const childrenByParent = new Map<string, typeof rawCategories>();
      for (const c of rawCategories) {
        if (!c.parent_id) continue;
        const list = childrenByParent.get(c.parent_id) ?? [];
        list.push(c);
        childrenByParent.set(c.parent_id, list);
      }
      const out: Array<{ cat: (typeof rawCategories)[number]; isChild: boolean }> = [];
      const seen = new Set<string>();
      for (const p of parents) {
        out.push({ cat: p, isChild: false });
        seen.add(p.id);
        for (const ch of childrenByParent.get(p.id) ?? []) {
          out.push({ cat: ch, isChild: true });
          seen.add(ch.id);
        }
      }
      for (const c of rawCategories) {
        if (!seen.has(c.id)) out.push({ cat: c, isChild: false });
      }
      return out.slice(0, 60);
    })();

    const categories: LinkTargetOption[] = orderedCategories.map(({ cat: c, isChild }) => {
      const slug = c.slug!.trim();
      const href = isStall ? `/shop?cat=${encodeURIComponent(c.id)}` : `/collections/${slug}`;
      const subtitle = isStall ? `/shop?cat=${slug}` : `/collections/${slug}`;
      return {
        type: "category",
        id: c.id,
        label: isChild ? `↳ ${c.name}` : c.name,
        href,
        subtitle,
        ...(isChild && c.parent_name ? { hint: c.parent_name } : {}),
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
    ).map((p) => {
      const href = productPath({ id: p.id, handle: p.handle });
      return {
        type: "product",
        id: p.id,
        label: p.name,
        href,
        subtitle: href,
        imageUrl: p.image_url ?? null,
      };
    });

    const posts: LinkTargetOption[] = (
      (postsRes.data ?? []) as Array<{
        id: string;
        title: string;
        slug?: string | null;
        cover_url?: string | null;
      }>
    )
      .filter((p) => Boolean(p.slug?.trim()))
      .map((p) => {
        const slug = p.slug!.trim();
        return {
          type: "post",
          id: p.id,
          label: p.title,
          href: `/blog/${slug}`,
          subtitle: `/blog/${slug}`,
          imageUrl: p.cover_url ?? null,
        };
      });

    return NextResponse.json(
      { isWebsite, isStall, hasBlog, bookingsLive, pages, categories, products, posts, checkedTarget },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("[dashboard/link-targets GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to load link options" },
      { status: 500 }
    );
  }
}
