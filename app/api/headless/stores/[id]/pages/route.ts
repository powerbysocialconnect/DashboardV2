import { NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getStoreCorsHeaders,
  handleHeadlessOptions,
  HEADLESS_READ_CACHE_HEADER,
  headlessJson,
} from "@/lib/headless/http";
import { assertStorePublic } from "@/lib/headless/storeGate";

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = await createServerSupabaseClient();
  const storeId = params.id;
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;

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
    const header_menu = published
      .filter((p) => p.show_in_header)
      .sort((a, b) => (a.nav_order ?? 0) - (b.nav_order ?? 0))
      .map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        nav_order: p.nav_order,
      }));

    const footer_menu = published
      .filter((p) => p.show_in_footer)
      .sort((a, b) => (a.footer_order ?? 0) - (b.footer_order ?? 0))
      .map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        footer_order: p.footer_order,
      }));

    return headlessJson(
      {
        pages: published,
        header_menu,
        footer_menu,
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
