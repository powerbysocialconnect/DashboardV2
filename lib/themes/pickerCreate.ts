import type { SupabaseClient } from "@supabase/supabase-js";
import { checkProductLimit } from "@/lib/billing/enforcement";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import type { PickerCategory, PickerProductLike } from "./catalogPicker";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MAX_PICKER_IMAGE_URL_LENGTH = 2048;

/**
 * Accepts only https:// image URLs within a sensible length limit (no http://,
 * no relative or protocol-relative paths, no javascript:/data: schemes, no whitespace).
 */
export function isValidPickerImageUrl(value: string): boolean {
  if (!value || value.length > MAX_PICKER_IMAGE_URL_LENGTH) return false;
  if (/\s/.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function slugifyCategoryName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
  return base || "category";
}

export async function lookupPickerCategories(
  admin: SupabaseClient,
  storeId: string
): Promise<PickerCategory[]> {
  const [{ data: rawCategories, error: catErr }, { data: products, error: prodErr }] =
    await Promise.all([
      admin
        .from("categories")
        .select("id, name, slug, image_url, active")
        .eq("store_id", storeId)
        .order("name"),
      admin
        .from("products")
        .select("id, category_id, active, status, product_categories(category_id)")
        .eq("store_id", storeId)
        .eq("active", true),
    ]);

  if (catErr) throw catErr;
  if (prodErr) throw prodErr;

  const counts = new Map<string, number>();
  for (const row of (products ?? []) as Array<{
    id: string;
    category_id?: string | null;
    status?: string | null;
    product_categories?: Array<{ category_id?: string | null }> | null;
  }>) {
    if (row.status === "draft" || row.status === "archived") continue;
    const catIds = new Set<string>();
    if (row.category_id) catIds.add(row.category_id);
    if (Array.isArray(row.product_categories)) {
      for (const link of row.product_categories) {
        if (link?.category_id) catIds.add(link.category_id);
      }
    }
    for (const cid of catIds) {
      counts.set(cid, (counts.get(cid) ?? 0) + 1);
    }
  }

  return (rawCategories ?? []).map(
    (c: { id: string; name: string; slug?: string | null; image_url?: string | null; active?: boolean | null }) => ({
      id: c.id,
      name: c.name,
      slug: c.slug ?? null,
      image_url: c.image_url ?? null,
      active: c.active !== false,
      product_count: counts.get(c.id) ?? 0,
    })
  );
}

export type CreateCategoryResult =
  | { ok: true; category: PickerCategory }
  | { ok: false; status: number; error: string };

/**
 * Creates a store-scoped category from inside the theme editor picker.
 * Deduplicates slug automatically if the base slug is already taken in this store.
 */
export async function createPickerCategory(
  admin: SupabaseClient,
  storeId: string,
  input: { name?: unknown; imageUrl?: unknown; active?: unknown }
): Promise<CreateCategoryResult> {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) {
    return { ok: false, status: 400, error: "Category name is required." };
  }
  if (name.length > 120) {
    return { ok: false, status: 400, error: "Category name must be 120 characters or fewer." };
  }

  const imageUrl = typeof input.imageUrl === "string" ? input.imageUrl.trim() : "";
  if (imageUrl && !isValidPickerImageUrl(imageUrl)) {
    return {
      ok: false,
      status: 400,
      error: `Photo URL must be a valid https:// address (max ${MAX_PICKER_IMAGE_URL_LENGTH} characters).`,
    };
  }

  const active = input.active === false ? false : true;
  const baseSlug = slugifyCategoryName(name);

  // Pick a unique slug for this store so creating a category never fails on slug clash.
  const { data: existingSlugs } = await admin
    .from("categories")
    .select("slug")
    .eq("store_id", storeId)
    .ilike("slug", `${baseSlug}%`);

  const taken = new Set(
    ((existingSlugs ?? []) as Array<{ slug?: string | null }>)
      .map((r) => (r.slug || "").toLowerCase())
      .filter(Boolean)
  );

  let slug = baseSlug;
  let suffix = 2;
  while (taken.has(slug)) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const { data, error } = await admin
    .from("categories")
    .insert({
      store_id: storeId,
      name,
      slug,
      image_url: imageUrl || null,
      parent_id: null,
      sort_order: 1,
      active,
    })
    .select("id, name, slug, image_url, active")
    .single();

  if (error || !data) {
    return {
      ok: false,
      status: 500,
      error: error?.message || "Could not create category.",
    };
  }

  return {
    ok: true,
    category: {
      id: data.id,
      name: data.name,
      slug: data.slug ?? null,
      image_url: data.image_url ?? null,
      active: data.active !== false,
      product_count: 0,
    },
  };
}

export type CreateProductResult =
  | { ok: true; product: PickerProductLike }
  | { ok: false; status: number; error: string };

/**
 * Creates a store-scoped product from inside the theme editor picker.
 * Enforces store product plan limits and verifies any chosen category belongs to the store.
 */
export async function createPickerProduct(
  admin: SupabaseClient,
  storeId: string,
  input: {
    name?: unknown;
    price?: unknown;
    imageUrl?: unknown;
    categoryId?: unknown;
    active?: unknown;
  }
): Promise<CreateProductResult> {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) {
    return { ok: false, status: 400, error: "Product name is required." };
  }
  if (name.length > 200) {
    return { ok: false, status: 400, error: "Product name must be 200 characters or fewer." };
  }

  const rawPrice =
    typeof input.price === "number"
      ? input.price
      : typeof input.price === "string" && input.price.trim() !== ""
        ? Number(input.price)
        : NaN;
  if (!Number.isFinite(rawPrice) || rawPrice < 0) {
    return { ok: false, status: 400, error: "Enter a valid price (0 or more)." };
  }
  const price = Math.round(rawPrice * 100) / 100;

  const imageUrl = typeof input.imageUrl === "string" ? input.imageUrl.trim() : "";
  if (imageUrl && !isValidPickerImageUrl(imageUrl)) {
    return {
      ok: false,
      status: 400,
      error: `Photo URL must be a valid https:// address (max ${MAX_PICKER_IMAGE_URL_LENGTH} characters).`,
    };
  }

  let categoryId: string | null = null;
  if (typeof input.categoryId === "string" && input.categoryId.trim()) {
    const cid = input.categoryId.trim();
    if (!UUID_RE.test(cid)) {
      return { ok: false, status: 400, error: "Invalid category." };
    }
    const { data: cat } = await admin
      .from("categories")
      .select("id")
      .eq("id", cid)
      .eq("store_id", storeId)
      .maybeSingle();
    if (!cat) {
      return { ok: false, status: 400, error: "Category not found in this store." };
    }
    categoryId = cat.id;
  }

  // Enforce plan product limit
  const { data: storeRow } = await admin
    .from("stores")
    .select("id, current_plan_name")
    .eq("id", storeId)
    .maybeSingle();

  if (storeRow) {
    const limitCheck = await checkProductLimit(
      admin,
      storeId,
      resolveStorePlan(storeRow).slug
    );
    if (!limitCheck.allowed) {
      return {
        ok: false,
        status: 403,
        error: limitCheck.message || "You have reached your plan's product limit.",
      };
    }
  }

  const { data, error } = await admin
    .from("products")
    .insert({
      store_id: storeId,
      name,
      price,
      stock: 0,
      category_id: categoryId,
      image_url: imageUrl || null,
      image_urls: imageUrl ? [imageUrl] : [],
      active: false,
      status: "draft",
      variants: null,
    })
    .select("id, name, category_id, price, image_urls, active, status, stock")
    .single();

  if (error || !data) {
    return {
      ok: false,
      status: 500,
      error: error?.message || "Could not create product.",
    };
  }

  if (categoryId) {
    await admin.from("product_categories").insert({
      product_id: data.id,
      category_id: categoryId,
    });
  }

  return {
    ok: true,
    product: {
      id: data.id,
      name: data.name,
      category_id: data.category_id ?? null,
      price: data.price,
      image_urls: Array.isArray(data.image_urls) ? data.image_urls : [],
      active: false,
      status: "draft",
      stock: data.stock ?? 0,
      product_variants: [],
      product_categories: categoryId ? [{ category_id: categoryId }] : [],
    },
  };
}
