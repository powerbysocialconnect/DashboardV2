import { NextRequest } from "next/server";
import {
  getStoreCorsHeaders,
  handleHeadlessOptions,
  HEADLESS_READ_CACHE_HEADER,
  headlessJson,
} from "@/lib/headless/http";
import { assertStorePublic, getHeadlessStoreClient } from "@/lib/headless/storeGate";
import { loadResolvedStoreMenus } from "@/lib/menus/resolveStoreMenus";
import { menuItemsToNavPages } from "@/lib/menus/navPageHelpers";

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const storeId = params.id;
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;
  const supabase = await getHeadlessStoreClient(gate);

  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug");
  const corsHeaders = gate.corsHeaders;

  try {
    if (slug) {
      const { data: page, error } = await supabase
        .from("store_pages")
        .select(
          "id,title,slug,page_type,content_json,show_in_header,show_in_footer,nav_order,footer_order,seo_title,seo_description,updated_at"
        )
        .eq("store_id", storeId)
        .eq("is_published", true)
        .eq("slug", slug)
        .maybeSingle();

      if (error) {
        return headlessJson(
          { error: { code: "DATABASE_ERROR", message: error.message } },
          { status: 400, corsHeaders }
        );
      }

      if (!page) {
        return headlessJson(
          { error: { code: "NOT_FOUND", message: "Page not found" } },
          { status: 404, corsHeaders }
        );
      }

      return headlessJson({ page }, { cacheControl: HEADLESS_READ_CACHE_HEADER, corsHeaders });
    }

    const { data: pages, error } = await supabase
      .from("store_pages")
      .select(
        "id,title,slug,page_type,content_json,show_in_header,show_in_footer,nav_order,footer_order,seo_title,seo_description,updated_at"
      )
      .eq("store_id", storeId)
      .eq("is_published", true)
      .order("nav_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      return headlessJson(
        { error: { code: "DATABASE_ERROR", message: error.message } },
        { status: 400, corsHeaders }
      );
    }

    const published = pages || [];
    const resolvedMenus = await loadResolvedStoreMenus(supabase, storeId);

    const header_menu = menuItemsToNavPages(resolvedMenus.header).map((item, idx) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      href: item.href,
      open_in_new_tab: Boolean(item.openInNewTab),
      nav_order: idx,
      ...(item.children && item.children.length > 0
        ? {
            children: item.children.map((c, cIdx) => ({
              id: c.id,
              title: c.title,
              slug: c.slug,
              href: c.href,
              open_in_new_tab: Boolean(c.openInNewTab),
              nav_order: cIdx,
            })),
          }
        : {}),
    }));

    const footer_menu = menuItemsToNavPages(
      resolvedMenus.footer.flatMap((m) => m.items)
    ).map((item, idx) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      href: item.href,
      open_in_new_tab: Boolean(item.openInNewTab),
      footer_order: idx,
    }));

    return headlessJson(
      {
        pages: published,
        header_menu,
        footer_menu,
        menus_source: resolvedMenus.source,
      },
      { cacheControl: HEADLESS_READ_CACHE_HEADER, corsHeaders }
    );
  } catch (err) {
    console.error(`[HEADLESS PAGES ERROR]`, err);
    return headlessJson(
      {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred while fetching pages.",
        },
      },
      { status: 500, corsHeaders }
    );
  }
}
