/**
 * Seeds full editable, non-buyable demo content (`is_demo = true`) for new stores,
 * websites, and stalls, and when switching themes on a store that has no owner products.
 *
 * Guarantees:
 * - La Famous Boutique (`la-famous-boutique`) is strictly off limits and never touched.
 * - Existing stores with any owner product (`is_demo = false`) never get demo products
 *   added and never have owner content overwritten or deleted.
 * - Retry-safe / idempotent via unique `(store_id, demo_seed_key)` / `(store_id, slug)` indexes.
 * - Never writes invented social links or contact details onto `stores`.
 * - Never seeds fake sale prices (`compare_at_price` is always `null`).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getThemeByCode, resolveThemeCode } from "./registry";
import type { ThemeShowcase, ShowcaseProduct, ShowcaseCategory } from "./showcase";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { createStoreMenu, replaceStoreMenuAtomic, type NormalizedMenuItemInput } from "@/lib/menus/menuService";

const EXEMPT_THEMES = new Set(["la-famous-boutique"]);

export interface DemoContentPayload {
  themeCode: string;
  categories: ShowcaseCategory[];
  products: ShowcaseProduct[];
  pinnedProduct: ShowcaseProduct | null;
  posts: Array<{
    slug: string;
    title: string;
    summary?: string;
    bodyHtml?: string;
    coverUrl?: string;
    coverAlt?: string;
    tags?: string[];
  }>;
  pages: Array<{
    slug: string;
    title: string;
    contentJson: Record<string, unknown>[];
  }>;
  headerPages: NavPage[];
  isStall: boolean;
  isWebsite: boolean;
  sectionOverrides: Record<string, Record<string, unknown>>;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "item"
  );
}

function titleFromSlug(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Loads the canonical demo content for any theme (except off-limits la-famous-boutique):
 * 1. `themes/<code>/showcase.ts` when present (including northform).
 * 2. Stall `definition.ts` (`catalog.items`, `catalog.categories`, and `pinned_item`) for stall themes.
 */
export async function loadThemeDemoPayload(rawThemeCode: string): Promise<DemoContentPayload | null> {
  const code = resolveThemeCode(String(rawThemeCode || "").trim().toLowerCase());
  if (!code || EXEMPT_THEMES.has(code)) return null;

  const themeDef = getThemeByCode(code);
  if (!themeDef) return null;

  // 1. Try themes/<code>/showcase.ts
  let showcase: ThemeShowcase | null = null;
  try {
    const mod = (await import(`@/themes/${code}/showcase`)) as { showcase?: ThemeShowcase };
    if (mod?.showcase) showcase = mod.showcase;
  } catch {
    showcase = null;
  }

  if (showcase) {
    const posts = (showcase.posts ?? []).map((p) => ({
      slug: p.slug || slugify(p.title),
      title: p.title,
      summary: p.summary ?? "",
      bodyHtml: `<p>${p.summary || p.title}</p>`,
      coverUrl: p.coverUrl ?? undefined,
      coverAlt: p.coverAlt ?? p.title,
      tags: Array.isArray((p as any).tags) ? ((p as any).tags as string[]) : [],
    }));
    const pages = Object.entries(showcase.demoPages ?? {}).map(([slug, blocks]) => ({
      slug: slugify(slug),
      title: titleFromSlug(slug),
      contentJson: Array.isArray(blocks) ? blocks : [],
    }));
    return {
      themeCode: code,
      categories: showcase.categories ?? [],
      products: showcase.products ?? [],
      pinnedProduct: null,
      posts,
      pages,
      headerPages: showcase.headerPages ?? [],
      isStall: false,
      isWebsite: Boolean(themeDef.websiteOnly),
      sectionOverrides: showcase.sections ?? {},
    };
  }

  // 2. Stall themes without showcase.ts: read catalog.items, catalog.categories & pinned_item from definition.ts
  const catalogSec = themeDef.editableSections.find((s) => s.id === "catalog" || s.type === "stall_catalog");
  if (catalogSec) {
    const rawCats = catalogSec.fields.find((f) => f.key === "categories")?.defaultValue;
    const rawItems = catalogSec.fields.find((f) => f.key === "items")?.defaultValue;
    const categories: ShowcaseCategory[] = Array.isArray(rawCats)
      ? (rawCats as unknown[])
          .map((c) => (typeof c === "string" ? c.trim() : String((c as any)?.name ?? "").trim()))
          .filter(Boolean)
          .map((name) => ({ name, image: "" }))
      : [];
    const products: ShowcaseProduct[] = Array.isArray(rawItems)
      ? (rawItems as Array<Record<string, unknown>>).map((it) => {
          const img = String(it.image ?? "").trim();
          const altImg = String(it.altImage ?? "").trim();
          return {
            name: String(it.title ?? it.name ?? "Sample item"),
            price: Number(it.price ?? 0) || 0,
            image: img,
            gallery: altImg ? [altImg] : [],
            description: String(it.description ?? ""),
            extra: {
              categoryName: String(it.category ?? "").trim(),
              size_label: it.size ? String(it.size) : null,
              condition: it.condition ? String(it.condition) : null,
              postage_price: typeof it.postage === "number" ? it.postage : 0,
              stock: it.sold ? 0 : 1,
              one_of_one: true,
              accept_offers: true,
            },
          };
        })
      : [];

    // Seed the demo's actual pinned item (e.g. Bubblegum Pop "Cherry Star Necklace", Kicks Vault "OXBLOOD COURT LOW")
    let pinnedProduct: ShowcaseProduct | null = null;
    const pinnedSec = themeDef.editableSections.find((s) => s.id === "pinned_item" || s.type === "stall_pinned_item");
    if (pinnedSec && pinnedSec.defaultEnabled !== false) {
      const fVal = (k: string) => pinnedSec.fields.find((f) => f.key === k)?.defaultValue;
      const pinTitle = String(fVal("title") ?? "").trim();
      const pinImg = String(fVal("image") ?? "").trim();
      const pinPrice = Number(fVal("price") ?? 0) || 0;
      const pinPostage = Number(fVal("postage") ?? 0) || 0;
      const pinMeta = String(fVal("meta") ?? "").trim();
      if (pinTitle && !products.some((p) => p.name.toLowerCase() === pinTitle.toLowerCase())) {
        const metaParts = pinMeta.split("·").map((s) => s.trim()).filter(Boolean);
        pinnedProduct = {
          name: pinTitle,
          price: pinPrice > 0 ? pinPrice : 18,
          image: pinImg,
          gallery: [],
          description: pinMeta || pinTitle,
          extra: {
            size_label: metaParts[0]?.startsWith("Size ") ? metaParts[0].replace(/^Size\s+/i, "") : null,
            condition: metaParts[metaParts.length - 1] ?? "New",
            postage_price: pinPostage,
            stock: 1,
            one_of_one: true,
            accept_offers: true,
            pinned: true,
          },
        };
      }
    }

    return {
      themeCode: code,
      categories,
      products,
      pinnedProduct,
      posts: [],
      pages: [],
      headerPages: [],
      isStall: true,
      isWebsite: false,
      sectionOverrides: {},
    };
  }

  return {
    themeCode: code,
    categories: [],
    products: [],
    pinnedProduct: null,
    posts: [],
    pages: [],
    headerPages: [],
    isStall: false,
    isWebsite: Boolean(themeDef.websiteOnly),
    sectionOverrides: {},
  };
}

export interface SeedDemoResult {
  seeded: boolean;
  reason?: "exempt" | "no_payload" | "has_owner_products" | "error";
  errors?: string[];
  categoriesSeeded: number;
  productsSeeded: number;
  variantsSeeded: number;
  pagesSeeded: number;
  postsSeeded: number;
}

/**
 * Seeds normalized `product_option_groups`, `product_option_values`, `product_variants`,
 * and `product_variant_options` for a demo product whose showcase `extra` includes them.
 * Retry-safe: skips if the product already has option groups.
 */
async function seedProductOptionsAndVariants(
  admin: SupabaseClient,
  productId: string,
  extra: Record<string, unknown>
): Promise<number> {
  const rawGroups = Array.isArray(extra.product_option_groups)
    ? (extra.product_option_groups as Array<Record<string, unknown>>)
    : [];
  const rawVariants = Array.isArray(extra.product_variants)
    ? (extra.product_variants as Array<Record<string, unknown>>)
    : [];
  if (rawGroups.length === 0 || rawVariants.length === 0) return 0;

  // Idempotency: if option groups already exist for this product, skip
  const { count: existingGroups } = await admin
    .from("product_option_groups")
    .select("id", { count: "exact", head: true })
    .eq("product_id", productId);
  if ((existingGroups ?? 0) > 0) return 0;

  // Map showcase fake option_value_id -> real inserted option_value UUID
  const valueIdMap = new Map<string, string>();
  for (let gIdx = 0; gIdx < rawGroups.length; gIdx++) {
    const g = rawGroups[gIdx];
    const groupName = String(g.name ?? "").trim();
    if (!groupName) continue;
    const { data: insertedGroup, error: gErr } = await admin
      .from("product_option_groups")
      .insert({
        product_id: productId,
        name: groupName,
        position: typeof g.position === "number" ? g.position : gIdx,
      })
      .select("id")
      .single();
    if (gErr || !insertedGroup) continue;

    const rawVals = Array.isArray(g.product_option_values)
      ? (g.product_option_values as Array<Record<string, unknown>>)
      : [];
    for (let vIdx = 0; vIdx < rawVals.length; vIdx++) {
      const v = rawVals[vIdx];
      const valText = String(v.value ?? "").trim();
      if (!valText) continue;
      const { data: insertedVal } = await admin
        .from("product_option_values")
        .insert({
          option_group_id: insertedGroup.id,
          value: valText,
          position: typeof v.position === "number" ? v.position : vIdx,
        })
        .select("id")
        .single();
      if (insertedVal?.id && v.id) {
        valueIdMap.set(String(v.id), insertedVal.id);
      }
    }
  }

  let variantsCreated = 0;
  for (let vIdx = 0; vIdx < rawVariants.length; vIdx++) {
    const v = rawVariants[vIdx];
    const { data: insertedVar, error: vErr } = await admin
      .from("product_variants")
      .insert({
        product_id: productId,
        sku: v.sku ? String(v.sku) : null,
        price: typeof v.price === "number" ? v.price : null,
        // Never seed fake sale prices on demo variants
        compare_at_price: null,
        stock: typeof v.stock === "number" ? v.stock : 8,
        active: v.active !== false,
        is_default: v.is_default === true,
        position: vIdx,
      })
      .select("id")
      .single();
    if (vErr || !insertedVar) continue;
    variantsCreated += 1;

    const pvos = Array.isArray(v.product_variant_options)
      ? (v.product_variant_options as Array<Record<string, unknown>>)
      : [];
    const linkRows: Array<{ variant_id: string; option_value_id: string }> = [];
    for (const pvo of pvos) {
      const origId = String(pvo.option_value_id ?? (pvo.product_option_values as any)?.id ?? "");
      const realValId = valueIdMap.get(origId);
      if (realValId) {
        linkRows.push({ variant_id: insertedVar.id, option_value_id: realValId });
      }
    }
    if (linkRows.length > 0) {
      await admin.from("product_variant_options").insert(linkRows);
    }
  }
  return variantsCreated;
}

/**
 * Seeds a theme's full demo content into a store as real, editable `is_demo = true` records.
 * - Safe to retry: unique `(store_id, demo_seed_key)` / `(store_id, slug)` prevents duplicates.
 * - Never touches owner items (`is_demo = false`).
 * - Never runs for `la-famous-boutique`.
 */
export async function seedThemeDemoContent(
  admin: SupabaseClient,
  storeId: string,
  rawThemeCode: string,
  options: { mode: "create" | "switch" } = { mode: "create" }
): Promise<SeedDemoResult> {
  const empty: SeedDemoResult = {
    seeded: false,
    categoriesSeeded: 0,
    productsSeeded: 0,
    variantsSeeded: 0,
    pagesSeeded: 0,
    postsSeeded: 0,
  };

  const code = resolveThemeCode(String(rawThemeCode || "").trim().toLowerCase());
  if (!code || EXEMPT_THEMES.has(code)) {
    return { ...empty, reason: "exempt" };
  }

  const payload = await loadThemeDemoPayload(code);
  if (!payload) {
    return { ...empty, reason: "no_payload" };
  }

  // Check if the store already has any owner products (`is_demo = false`).
  const { count: ownerProductCount, error: ownerCountErr } = await admin
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId)
    .eq("is_demo", false);

  if (ownerCountErr) {
    console.error("[seedDemoContent] owner product check failed:", ownerCountErr.message);
    return { ...empty, reason: "error", errors: [ownerCountErr.message] };
  }

  if ((ownerProductCount ?? 0) > 0) {
    return { ...empty, reason: "has_owner_products" };
  }

  const errors: string[] = [];

  // On theme switch (with zero owner products), replace ONLY untouched demo records (`is_demo = true`)
  // and replace ONLY an untouched seeded demo header menu (`is_demo = true`) so owner-edited menus are never lost.
  if (options.mode === "switch") {
    const [dProd, dCat, dPost, dPage, dMenu] = await Promise.all([
      admin.from("products").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("categories").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("blog_posts").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("store_pages").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("store_menus").delete().eq("store_id", storeId).eq("location", "header").eq("is_demo", true),
    ]);
    for (const [label, res] of [
      ["products delete", dProd],
      ["categories delete", dCat],
      ["blog_posts delete", dPost],
      ["store_pages delete", dPage],
      ["store_menus delete", dMenu],
    ] as const) {
      if (res?.error) {
        console.error(`[seedDemoContent] ${label} failed:`, res.error.message);
        errors.push(`${label}: ${res.error.message}`);
      }
    }
  }

  // 1. Seed categories (deduped by slug; canonical first occurrence wins so no serum-2 / serum-3 clutter)
  const catIdBySlug = new Map<string, string>();
  const catIdByIndex: string[] = [];
  if (payload.categories.length > 0) {
    const seenCatSlugs = new Set<string>();
    const uniqueCats: Array<{ origIdx: number; name: string; slug: string; image: string }> = [];
    payload.categories.forEach((cat, idx) => {
      const slug = slugify(cat.name);
      if (seenCatSlugs.has(slug)) return;
      seenCatSlugs.add(slug);
      uniqueCats.push({ origIdx: idx, name: cat.name, slug, image: cat.image || "" });
    });

    const catRows = uniqueCats.map((cat, idx) => ({
      store_id: storeId,
      name: cat.name,
      slug: cat.slug,
      image_url: cat.image || null,
      active: true,
      sort_order: idx,
      is_demo: true,
      demo_seed_key: `${code}:cat:${idx}:${cat.slug}`,
    }));
    const { error: catErr } = await admin
      .from("categories")
      .upsert(catRows, { onConflict: "store_id,slug", ignoreDuplicates: true });
    if (catErr) {
      console.error("[seedDemoContent] categories upsert failed:", catErr.message);
      errors.push(`categories: ${catErr.message}`);
    }

    const { data: savedCats } = await admin
      .from("categories")
      .select("id, slug, demo_seed_key")
      .eq("store_id", storeId)
      .eq("is_demo", true);

    for (const c of savedCats ?? []) {
      if (c.slug) catIdBySlug.set(c.slug, c.id);
    }
    payload.categories.forEach((cat, idx) => {
      const id = catIdBySlug.get(slugify(cat.name));
      if (id) catIdByIndex[idx] = id;
    });
  }

  // 2. Seed products in exact demo order (staggered created_at descending so ORDER BY created_at DESC matches idx 0..N)
  let productsSeeded = 0;
  let variantsSeeded = 0;
  const allProducts: Array<{ prod: ShowcaseProduct; key: string; idx: number; isPinned: boolean }> = [
    ...payload.products.map((prod, idx) => ({
      prod,
      key: `${code}:prod:${idx}:${slugify(prod.name)}`,
      idx,
      isPinned: false,
    })),
    ...(payload.pinnedProduct
      ? [
          {
            prod: payload.pinnedProduct,
            key: `${code}:pinned:0:${slugify(payload.pinnedProduct.name)}`,
            idx: payload.products.length,
            isPinned: true,
          },
        ]
      : []),
  ];

  if (allProducts.length > 0) {
    const baseMs = Date.now();
    const prodRows = allProducts.map(({ prod, key, idx, isPinned }) => {
      const slug = slugify(prod.name);
      const extra = (prod.extra ?? {}) as Record<string, unknown>;
      const imageUrls = [prod.image, ...(prod.gallery ?? [])].filter(Boolean);
      let categoryId: string | null = null;
      if (typeof extra.categoryName === "string" && extra.categoryName) {
        categoryId = catIdBySlug.get(slugify(extra.categoryName)) ?? null;
      } else if (catIdByIndex.length > 0) {
        categoryId = catIdByIndex[idx % catIdByIndex.length] ?? null;
      }

      return {
        store_id: storeId,
        name: prod.name,
        handle: `${slug}-${idx + 1}`,
        description: prod.description ?? "",
        price: prod.price,
        // Never seed fake sale prices on demo items (Founder rule: sale badges only on real discounts)
        compare_at_price: null,
        stock: typeof extra.stock === "number" ? extra.stock : 10,
        image_url: imageUrls[0] ?? null,
        image_urls: imageUrls,
        category_id: categoryId,
        active: true,
        status: "active",
        visibility: "visible",
        sizes: Array.isArray(extra.sizes) ? extra.sizes : [],
        colors: Array.isArray(extra.colors) ? extra.colors : [],
        variants: extra.variants ?? [],
        custom_content: extra.custom_content ?? {},
        size_label: typeof extra.size_label === "string" ? extra.size_label : null,
        condition: typeof extra.condition === "string" ? extra.condition : null,
        postage_price: typeof extra.postage_price === "number" ? extra.postage_price : 0,
        one_of_one: typeof extra.one_of_one === "boolean" ? extra.one_of_one : false,
        accept_offers: typeof extra.accept_offers === "boolean" ? extra.accept_offers : false,
        pinned: isPinned || extra.pinned === true,
        created_at: new Date(baseMs - idx * 1000).toISOString(),
        is_demo: true,
        demo_seed_key: key,
      };
    });

    const { error: prodErr } = await admin
      .from("products")
      .upsert(prodRows, { onConflict: "store_id,demo_seed_key", ignoreDuplicates: true });
    if (prodErr) {
      console.error("[seedDemoContent] products upsert failed:", prodErr.message);
      errors.push(`products: ${prodErr.message}`);
    }

    const { data: savedProds } = await admin
      .from("products")
      .select("id, category_id, demo_seed_key")
      .eq("store_id", storeId)
      .eq("is_demo", true);

    productsSeeded = (savedProds ?? []).length;

    const prodIdByKey = new Map<string, string>();
    for (const p of savedProds ?? []) {
      if (p.demo_seed_key) prodIdByKey.set(p.demo_seed_key, p.id);
    }

    // Link product_categories for any seeded product with a category_id
    const pcLinks = (savedProds ?? [])
      .filter((p) => p.category_id)
      .map((p) => ({ product_id: p.id, category_id: p.category_id }));
    if (pcLinks.length > 0) {
      await admin
        .from("product_categories")
        .upsert(pcLinks, { onConflict: "product_id,category_id", ignoreDuplicates: true });
    }

    // Seed normalized product_option_groups / product_option_values / product_variants / product_variant_options
    for (const { prod, key } of allProducts) {
      const prodId = prodIdByKey.get(key);
      const extra = (prod.extra ?? {}) as Record<string, unknown>;
      if (prodId && Array.isArray(extra.product_option_groups) && Array.isArray(extra.product_variants)) {
        variantsSeeded += await seedProductOptionsAndVariants(admin, prodId, extra);
      }
    }
  }

  // 3. Seed demo pages (on brand-new store, rich demo pages win over empty starter drafts via ignoreDuplicates: false)
  let pagesSeeded = 0;
  const pagesToSeed = [...payload.pages];
  // For store themes with no custom showcase.headerPages (e.g. Motion, Core, Glowing), ensure published About & FAQ pages exist so the header matches the demo
  const needsDefaultStoreMenu = !payload.isStall && !payload.isWebsite && payload.headerPages.length === 0;
  if (needsDefaultStoreMenu) {
    const existingSlugs = new Set(pagesToSeed.map((p) => p.slug));
    if (!existingSlugs.has("about")) {
      pagesToSeed.push({
        slug: "about",
        title: "About",
        contentJson: [{ type: "paragraph", text: "Welcome to our store. Edit this page in your dashboard to share your story." }],
      });
    }
    if (!existingSlugs.has("faq")) {
      pagesToSeed.push({
        slug: "faq",
        title: "FAQ",
        contentJson: [{ type: "paragraph", text: "Answers to common questions about sizing, orders and support." }],
      });
    }
  }

  if (pagesToSeed.length > 0) {
    const seenPageSlugs = new Set<string>();
    const pageRows = pagesToSeed
      .filter((p) => {
        if (seenPageSlugs.has(p.slug)) return false;
        seenPageSlugs.add(p.slug);
        return true;
      })
      .map((p) => ({
        store_id: storeId,
        title: p.title,
        slug: p.slug,
        content_json: p.contentJson,
        is_published: true,
        is_demo: true,
        demo_seed_key: `${code}:page:${p.slug}`,
      }));
    const { data: savedPages, error: pageErr } = await admin
      .from("store_pages")
      .upsert(pageRows, { onConflict: "store_id,slug", ignoreDuplicates: options.mode === "switch" })
      .select("id");
    if (pageErr) {
      console.error("[seedDemoContent] store_pages upsert failed:", pageErr.message);
      errors.push(`store_pages: ${pageErr.message}`);
    } else {
      pagesSeeded = (savedPages ?? []).length;
    }
  }

  // 4. Seed demo blog posts (idempotent)
  let postsSeeded = 0;
  if (payload.posts.length > 0) {
    const nowIso = new Date().toISOString();
    const seenPostSlugs = new Set<string>();
    const postRows = payload.posts
      .filter((p) => {
        if (seenPostSlugs.has(p.slug)) return false;
        seenPostSlugs.add(p.slug);
        return true;
      })
      .map((p) => ({
        store_id: storeId,
        title: p.title,
        slug: p.slug,
        summary: p.summary ?? "",
        body_html: p.bodyHtml ?? "",
        cover_url: p.coverUrl ?? null,
        cover_alt: p.coverAlt ?? p.title,
        tags: p.tags ?? [],
        status: "published",
        published_at: nowIso,
        is_demo: true,
        demo_seed_key: `${code}:post:${p.slug}`,
      }));
    const { data: savedPosts, error: postErr } = await admin
      .from("blog_posts")
      .upsert(postRows, { onConflict: "store_id,slug", ignoreDuplicates: true })
      .select("id");
    if (postErr) {
      console.error("[seedDemoContent] blog_posts upsert failed:", postErr.message);
      errors.push(`blog_posts: ${postErr.message}`);
    } else {
      postsSeeded = (savedPosts ?? []).length;
    }
  }

  // 5. Merge showcase sectionOverrides into store_theme_configs.theme_settings.sections
  if (Object.keys(payload.sectionOverrides).length > 0) {
    const { data: cfgRow } = await admin
      .from("store_theme_configs")
      .select("theme_settings")
      .eq("store_id", storeId)
      .maybeSingle();

    const ts = (cfgRow?.theme_settings ?? null) as Record<string, unknown> | null;
    if (ts && typeof ts === "object") {
      const existingSections = (ts.sections ?? {}) as Record<string, Record<string, unknown>>;
      const nextSections: Record<string, Record<string, unknown>> = { ...existingSections };
      for (const [secId, rawOverride] of Object.entries(payload.sectionOverrides)) {
        if (!rawOverride || typeof rawOverride !== "object") continue;
        const cleanOverride: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawOverride)) {
          if (secId === "header" && k === "logoImage") continue;
          if (typeof v === "string" && /^showcase-cat-(\d+)$/.test(v)) {
            const idx = Number(v.replace("showcase-cat-", "")) - 1;
            cleanOverride[k] = catIdByIndex[idx] ?? v;
          } else {
            cleanOverride[k] = v;
          }
        }
        nextSections[secId] = { ...(nextSections[secId] ?? {}), ...cleanOverride };
      }
      await admin
        .from("store_theme_configs")
        .update({
          theme_settings: { ...ts, sections: nextSections },
          updated_at: new Date().toISOString(),
        })
        .eq("store_id", storeId);
    }
  }

  // 6. Seed header menu from showcase.headerPages (or default About/FAQ for store themes)
  const navPages: NavPage[] =
    payload.headerPages.length > 0
      ? payload.headerPages
      : needsDefaultStoreMenu
        ? [
            { title: "About", slug: "about", href: "/pages/about" },
            { title: "FAQ", slug: "faq", href: "/pages/faq" },
          ]
        : [];

  if (navPages.length > 0) {
    try {
      const { data: existingHeader } = await admin
        .from("store_menus")
        .select("id, is_demo")
        .eq("store_id", storeId)
        .eq("location", "header")
        .maybeSingle();

      // Never touch an owner-edited header menu (`is_demo === false`) on theme switch
      const isOwnerEditedOnSwitch =
        options.mode === "switch" && existingHeader && existingHeader.is_demo !== true;

      let menuId = existingHeader?.id as string | undefined;
      let hasItems = false;
      if (menuId) {
        const { count } = await admin
          .from("store_menu_items")
          .select("id", { count: "exact", head: true })
          .eq("menu_id", menuId);
        hasItems = (count ?? 0) > 0;
      } else if (!isOwnerEditedOnSwitch) {
        const created = await createStoreMenu(admin, {
          storeId,
          title: "Header menu",
          location: "header",
        });
        if (created.ok) menuId = created.menu.id;
      }

      if (menuId && !hasItems && !isOwnerEditedOnSwitch) {
        const toNavInput = (p: NavPage): NormalizedMenuItemInput => {
          const rawHref = p.href || (p.slug ? `/${p.slug.replace(/^\/+/, "")}` : "/");
          return {
            label: p.title,
            link_type: "custom",
            target_id: null,
            target_url: rawHref,
            open_in_new_tab: Boolean(p.openInNewTab),
            ...(p.children && p.children.length > 0
              ? { children: p.children.map(toNavInput) }
              : {}),
          };
        };
        const replaced = await replaceStoreMenuAtomic(admin, {
          storeId,
          menuId,
          items: navPages.map(toNavInput),
        });
        if (replaced.ok) {
          await admin
            .from("store_menus")
            .update({ is_demo: true })
            .eq("id", menuId)
            .eq("store_id", storeId);
        }
      }
    } catch (err) {
      console.error("[seedDemoContent] header menu seed failed:", err);
      errors.push(`header_menu: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const anySeeded =
    catIdBySlug.size > 0 || productsSeeded > 0 || pagesSeeded > 0 || postsSeeded > 0;

  return {
    seeded: errors.length === 0 && (anySeeded || payload.products.length === 0),
    ...(errors.length > 0 ? { reason: "error" as const, errors } : {}),
    categoriesSeeded: catIdBySlug.size,
    productsSeeded,
    variantsSeeded,
    pagesSeeded,
    postsSeeded,
  };
}
