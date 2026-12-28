import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveStorefrontHostGate } from "@/lib/storefront/resolveHostGate";
import { isStorePubliclyAccessible } from "@/lib/stores/storeState";
import { getStoreOrigin } from "@/lib/stores/origin";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { blogIsOpen } from "@/lib/blog/blogRoute";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host") || "";
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";

  if (!host) return [];

  const supabase = await createServerSupabaseClient();
  const gate = await resolveStorefrontHostGate(supabase, host).catch(() => undefined);
  if (gate === undefined || (gate && !isStorePubliclyAccessible(gate.effective_state))) {
    return [];
  }

  const resolved = gate;
  if (!resolved) {
    return [{ url: `https://${rootDomain}`, lastModified: new Date() }];
  }

  const origin = getStoreOrigin({
    subdomain: resolved.subdomain,
    primaryDomain: resolved.primary_domain,
  });

  const nowIso = new Date().toISOString();
  const [{ data: products }, { data: categories }, { data: pages }, { data: posts }, { data: blogCategories }] = await Promise.all([
    supabase
      .from("products")
      .select("id, handle, updated_at")
      .eq("store_id", resolved.store_id)
      .eq("active", true)
      .eq("visibility", "visible")
      .eq("is_demo", false)
      .limit(500),
    supabase
      .from("categories")
      .select("slug")
      .eq("store_id", resolved.store_id)
      .eq("is_demo", false)
      .limit(100),
    supabase
      .from("store_pages")
      .select("slug, updated_at")
      .eq("store_id", resolved.store_id)
      .eq("is_published", true)
      .eq("is_demo", false)
      .limit(100),
    supabase
      .from("blog_posts")
      .select("slug, updated_at, category_id")
      .eq("store_id", resolved.store_id)
      .eq("is_demo", false)
      .in("status", ["published", "scheduled"])
      .lte("published_at", nowIso)
      .order("published_at", { ascending: false })
      .limit(500),
    supabase.from("blog_categories").select("id, slug").eq("store_id", resolved.store_id).limit(100),
  ]);

  // Same rule as the blog addresses: a website lists them only on a plan with the blog
  // and while its Blog page is shown to visitors.
  // The plan is not readable with the visitor's client, so this one lookup uses the server client.
  const admin = createAdminClient();
  const { data: storeRow } = await admin
    .from("stores")
    .select("id, current_plan_name, branding")
    .eq("id", resolved.store_id)
    .maybeSingle();
  const blogOpen = storeRow
    ? await blogIsOpen({ client: admin, isSiteMode: isSiteModeStore(storeRow), store: storeRow })
    : true;

  const entries: MetadataRoute.Sitemap = [
    { url: origin, lastModified: new Date() },
    { url: `${origin}/collections/all`, lastModified: new Date() },
  ];

  for (const c of categories || []) {
    if (c.slug) entries.push({ url: `${origin}/collections/${c.slug}` });
  }
  for (const p of pages || []) {
    if (p.slug && (blogOpen || p.slug !== "blog")) {
      entries.push({
        url: `${origin}/${p.slug}`,
        lastModified: p.updated_at ? new Date(p.updated_at) : undefined,
      });
    }
  }
  for (const prod of products || []) {
    entries.push({
      url: `${origin}/product/${prod.handle || prod.id}`,
      lastModified: prod.updated_at ? new Date(prod.updated_at) : undefined,
    });
  }

  if (blogOpen && (posts || []).length > 0) {
    entries.push({ url: `${origin}/blog`, lastModified: new Date() });
    const usedCategories = new Set((posts || []).map((p) => p.category_id));
    for (const c of blogCategories || []) {
      if (c.slug && usedCategories.has(c.id)) entries.push({ url: `${origin}/blog/category/${c.slug}` });
    }
    for (const post of posts || []) {
      entries.push({
        url: `${origin}/blog/${post.slug}`,
        lastModified: post.updated_at ? new Date(post.updated_at) : undefined,
      });
    }
  }

  return entries;
}
