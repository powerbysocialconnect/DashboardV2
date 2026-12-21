/**
 * PixeoCommerce — Shared Category & Product Picker Helpers and Storefront Resolvers
 *
 * Used by both the theme editor (CategoryPicker, ProductPicker, RepeaterField) and
 * storefront theme sections so adopting pickers in a theme is a small schema swap.
 *
 * Pure and dependency-free so unit tests and any theme renderer can import it directly.
 */

export type PickerCategory = {
  id: string;
  name: string;
  slug?: string | null;
  image_url?: string | null;
  active?: boolean | null;
  product_count?: number | null;
  parent_id?: string | null;
  parent_name?: string | null;
  sort_order?: number | null;
};

export type PickerProductLike = {
  id: string;
  name: string;
  slug?: string | null;
  handle?: string | null;
  category_id?: string | null;
  product_categories?: Array<{ category_id?: string | null }> | null;
  price?: number | null;
  image_url?: string | null;
  image_urls?: string[] | null;
  active?: boolean | null;
  status?: string | null;
  stock?: number | null;
  product_variants?: Array<{ price?: number | null; active?: boolean | null; stock?: number | null }> | null;
};

export type CatalogItemStatus = "unset" | "active" | "draft" | "empty" | "missing";

export const DEFAULT_CATEGORY_LIST_MAX = 8;

export const PICK_CATEGORY_LABEL = "Pick a category";
export const PICK_PRODUCT_LABEL = "Pick a product";
export const CATEGORY_REMOVED_WARNING = "This category was removed. Pick another.";
export const CATEGORY_HIDDEN_WARNING = "This category is hidden. Pick another.";
export const CATEGORY_EMPTY_WARNING = "This category has no products yet. Pick another.";
export const PRODUCT_REMOVED_WARNING = "This product was removed. Pick another.";
export const PRODUCT_HIDDEN_WARNING = "This product is a draft. Pick another.";

// ─── List reorder / selection helpers ────────────────────────────────────────

/** Reorder an id array by moving the item at `from` to `to`. Returns a new array. */
export function reorderPickerIds(ids: readonly string[], from: number, to: number): string[] {
  if (from === to || from < 0 || from >= ids.length || to < 0 || to >= ids.length) {
    return [...ids];
  }
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** Append an id if not already chosen and within `max` (when set). */
export function addPickerId(ids: readonly string[], id: string, max?: number | null): string[] {
  if (!id || ids.includes(id)) return [...ids];
  if (typeof max === "number" && max > 0 && ids.length >= max) return [...ids];
  return [...ids, id];
}

/** Add multiple ids at once (deduped), stopping at `max` when set. */
export function addPickerIdsBulk(
  ids: readonly string[],
  incoming: readonly string[],
  max?: number | null
): string[] {
  const next = [...ids];
  const seen = new Set(ids);
  for (const id of incoming) {
    if (!id || seen.has(id)) continue;
    if (typeof max === "number" && max > 0 && next.length >= max) break;
    seen.add(id);
    next.push(id);
  }
  return next;
}

/** Remove an id from a picked list. */
export function removePickerId(ids: readonly string[], id: string): string[] {
  return ids.filter((existing) => existing !== id);
}

// ─── Live status & link helpers ──────────────────────────────────────────────

export function isProductLive(product: Pick<PickerProductLike, "active" | "status"> | null | undefined): boolean {
  if (!product) return false;
  if (product.active === false) return false;
  if (product.status === "draft" || product.status === "archived") return false;
  return true;
}

export function isProductInCategory(
  product: Pick<PickerProductLike, "category_id" | "product_categories">,
  categoryId: string
): boolean {
  if (product.category_id === categoryId) return true;
  return Array.isArray(product.product_categories)
    ? product.product_categories.some((link) => link?.category_id === categoryId)
    : false;
}

export function countCategoryProducts(
  categoryId: string,
  products?: readonly PickerProductLike[]
): number | null {
  if (!products) return null;
  let count = 0;
  for (const p of products) {
    if (!isProductLive(p)) continue;
    if (isProductInCategory(p, categoryId)) count += 1;
  }
  return count;
}

export function categoryStatus(
  categoryId: string | null | undefined,
  categories: readonly PickerCategory[],
  opts?: { requireProducts?: boolean; products?: readonly PickerProductLike[] }
): CatalogItemStatus {
  const id = typeof categoryId === "string" ? categoryId.trim() : "";
  if (!id) return "unset";
  const cat = categories.find((c) => c.id === id);
  if (!cat) return "missing";
  if (cat.active === false) return "draft";
  if (opts?.requireProducts !== false) {
    const knownCount =
      typeof cat.product_count === "number"
        ? cat.product_count
        : countCategoryProducts(cat.id, opts?.products);
    if (knownCount === 0) return "empty";
  }
  return "active";
}

export function productStatus(
  productId: string | null | undefined,
  products: readonly PickerProductLike[]
): CatalogItemStatus {
  const id = typeof productId === "string" ? productId.trim() : "";
  if (!id) return "unset";
  const prod = products.find((p) => p.id === id);
  if (!prod) return "missing";
  if (!isProductLive(prod)) return "draft";
  return "active";
}

export function categoryHref(category: Pick<PickerCategory, "id" | "slug">): string {
  const seg = (category.slug || "").trim() || category.id;
  return `/collections/${seg}`;
}

export function productHref(product: Pick<PickerProductLike, "id" | "slug" | "handle">): string {
  const seg = (product.handle || product.slug || "").trim() || product.id;
  return `/product/${seg}`;
}

function firstProductImage(
  categoryId: string,
  products?: readonly PickerProductLike[]
): string {
  if (!products) return "";
  for (const p of products) {
    if (!isProductLive(p) || !isProductInCategory(p, categoryId)) continue;
    const img = p.image_urls?.[0] || p.image_url || "";
    if (img) return img;
  }
  return "";
}

function isProductSoldOutSimple(product: PickerProductLike): boolean {
  const variants = (product.product_variants ?? []).filter((v) => v && v.active !== false);
  if (variants.length > 0) {
    return variants.every((v) => typeof v.stock === "number" && v.stock <= 0);
  }
  return typeof product.stock === "number" && product.stock <= 0;
}

// ─── Category Tile Resolver ──────────────────────────────────────────────────

export interface CategoryTileInput {
  categoryId?: string | null;
  title?: string | null;
  image?: string | null;
  link?: string | null;
  subtitle?: string | null;
  badge?: string | null;
  [key: string]: unknown;
}

export interface CategoryTileSample {
  title?: string;
  image?: string;
  link?: string;
  subtitle?: string;
  badge?: string;
}

export interface ResolveCategoryTileOptions {
  isPreview: boolean;
  /** Sample fallback shown when nothing is picked yet (sample-data rule). */
  sample?: CategoryTileSample;
  /** When true (default), a picked category with 0 live products is treated as empty (hidden on live store). Set false to allow empty categories. */
  requireProducts?: boolean;
  /** Optional store products list for fallback cover image and empty-category checks. */
  products?: readonly PickerProductLike[];
}

export interface ResolvedCategoryTile {
  source: "category" | "legacy" | "sample" | "missing";
  categoryId: string | null;
  title: string;
  image: string;
  link: string;
  subtitle: string;
  badge: string;
  editorNotice: string | null;
  hasTitleOverride: boolean;
  hasImageOverride: boolean;
}

function cleanStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/**
 * Resolves a single category tile for storefront or editor preview.
 *
 * Rules:
 * - Picked category found and live -> fills title, photo and link from category;
 *   non-empty tile.title / tile.image act as editable overrides.
 * - Picked category deleted, hidden or empty -> returns `null` on live stores
 *   (no dead link or broken card), or a warning tile in editor preview.
 * - Nothing picked -> if the tile has a legacy saved custom URL (not just the sample default),
 *   keeps working as a legacy tile with no data migration; otherwise shows the sample tile
 *   (with "Pick a category" in the editor).
 */
export function resolveCategoryTile(
  tile: CategoryTileInput | null | undefined,
  categories: readonly PickerCategory[],
  opts: ResolveCategoryTileOptions
): ResolvedCategoryTile | null {
  const raw = tile ?? {};
  const categoryId = cleanStr(raw.categoryId);
  const customTitle = cleanStr(raw.title);
  const customImage = cleanStr(raw.image);
  const customLink = cleanStr(raw.link);
  const subtitle = cleanStr(raw.subtitle) || cleanStr(opts.sample?.subtitle);
  const badge = cleanStr(raw.badge) || cleanStr(opts.sample?.badge);

  if (categoryId) {
    const status = categoryStatus(categoryId, categories, {
      requireProducts: opts.requireProducts,
      products: opts.products,
    });
    const cat = categories.find((c) => c.id === categoryId) ?? null;

    if (status !== "active" || !cat) {
      if (!opts.isPreview) return null;
      const notice =
        status === "draft"
          ? CATEGORY_HIDDEN_WARNING
          : status === "empty"
            ? CATEGORY_EMPTY_WARNING
            : CATEGORY_REMOVED_WARNING;
      return {
        source: "missing",
        categoryId,
        title: customTitle || cat?.name || "Removed category",
        image: customImage || cleanStr(cat?.image_url),
        link: "#",
        subtitle,
        badge,
        editorNotice: notice,
        hasTitleOverride: Boolean(customTitle),
        hasImageOverride: Boolean(customImage),
      };
    }

    const catImage = cleanStr(cat.image_url) || firstProductImage(cat.id, opts.products);
    const title = customTitle || cat.name;
    const image = customImage || catImage;
    return {
      source: "category",
      categoryId: cat.id,
      title,
      image,
      link: categoryHref(cat),
      subtitle,
      badge,
      editorNotice: null,
      hasTitleOverride: Boolean(customTitle && customTitle !== cat.name),
      hasImageOverride: Boolean(customImage && customImage !== catImage),
    };
  }

  // No categoryId: distinguish an old saved URL tile (legacy) from an untouched sample tile.
  const sampleLink = cleanStr(opts.sample?.link);
  const sampleTitle = cleanStr(opts.sample?.title);
  const sampleImage = cleanStr(opts.sample?.image);

  const isLegacyUrlTile =
    Boolean(customLink) &&
    customLink !== "/collections/all" &&
    customLink !== sampleLink;

  const isLegacyEditedTile =
    Boolean(customLink) &&
    ((Boolean(customTitle) && customTitle !== sampleTitle) ||
      (Boolean(customImage) && customImage !== sampleImage));

  if (isLegacyUrlTile || (isLegacyEditedTile && !opts.sample)) {
    return {
      source: "legacy",
      categoryId: null,
      title: customTitle || sampleTitle || "Shop all",
      image: customImage || sampleImage,
      link: customLink,
      subtitle,
      badge,
      editorNotice: null,
      hasTitleOverride: false,
      hasImageOverride: false,
    };
  }

  // Nothing picked -> sample tile (sample-data rule: visible in editor and on fresh stores).
  const fallbackTitle = customTitle || sampleTitle;
  const fallbackImage = customImage || sampleImage;
  const fallbackLink = customLink || sampleLink || "/collections/all";

  if (!fallbackTitle && !fallbackImage && !opts.isPreview) {
    return null;
  }

  return {
    source: "sample",
    categoryId: null,
    title: fallbackTitle || "Category",
    image: fallbackImage,
    link: fallbackLink,
    subtitle,
    badge,
    editorNotice: opts.isPreview ? PICK_CATEGORY_LABEL : null,
    hasTitleOverride: false,
    hasImageOverride: false,
  };
}

/**
 * Resolves an array of category tiles, dropping hidden/removed tiles on live stores.
 * Pass `samples` matching the theme's default tiles so fresh stores stay populated.
 */
export function resolveCategoryTiles(
  tiles: readonly CategoryTileInput[] | null | undefined,
  categories: readonly PickerCategory[],
  opts: Omit<ResolveCategoryTileOptions, "sample"> & {
    samples?: readonly CategoryTileSample[];
  }
): ResolvedCategoryTile[] {
  const list = Array.isArray(tiles) ? tiles : [];
  const out: ResolvedCategoryTile[] = [];
  for (let i = 0; i < list.length; i++) {
    const resolved = resolveCategoryTile(list[i], categories, {
      ...opts,
      sample: opts.samples?.[i],
    });
    if (resolved) out.push(resolved);
  }
  return out;
}

// ─── Category List & Product Pick Resolvers ──────────────────────────────────

export interface ResolvedCategoryListResult<T extends PickerCategory = PickerCategory> {
  items: T[];
  isSample: boolean;
  missingIds: string[];
  editorNotice: string | null;
}

/**
 * Resolves a `category_list` field (ordered array of category ids).
 * Preserves the owner's chosen order. Deleted/hidden/empty categories are skipped on live stores.
 */
export function resolveCategoryList<T extends PickerCategory>(
  categoryIds: readonly string[] | null | undefined,
  categories: readonly T[],
  opts: { isPreview: boolean; requireProducts?: boolean; products?: readonly PickerProductLike[] }
): ResolvedCategoryListResult<T> {
  const ids = Array.isArray(categoryIds)
    ? categoryIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    : [];

  if (ids.length === 0) {
    return {
      items: [],
      isSample: true,
      missingIds: [],
      editorNotice: opts.isPreview ? PICK_CATEGORY_LABEL : null,
    };
  }

  const byId = new Map(categories.map((c) => [c.id, c]));
  const items: T[] = [];
  const missingIds: string[] = [];

  for (const id of ids) {
    const status = categoryStatus(id, categories, {
      requireProducts: opts.requireProducts,
      products: opts.products,
    });
    const cat = byId.get(id);
    if (status === "active" && cat) {
      items.push(cat);
    } else {
      missingIds.push(id);
    }
  }

  return {
    items,
    isSample: false,
    missingIds,
    editorNotice: opts.isPreview && missingIds.length > 0 ? CATEGORY_REMOVED_WARNING : null,
  };
}

/**
 * Selects categories for a CategoryGridSection (`source: "all" | "manual"`).
 * - Only filters by `categoryIds` when `source === "manual"` (leftover `categoryIds`
 *   are ignored when `source` is `"all"` or unset).
 * - On live stores, hidden (`active === false`) and empty categories are omitted.
 */
export function selectCategoryGridItems<T extends PickerCategory>(
  settings: { source?: unknown; categoryIds?: unknown } | null | undefined,
  categories: readonly T[],
  opts: { isPreview: boolean; products?: readonly PickerProductLike[]; requireProducts?: boolean }
): T[] {
  const selectedIds = Array.isArray(settings?.categoryIds) ? settings.categoryIds : [];
  if (settings?.source === "manual" && selectedIds.length > 0) {
    return resolveCategoryList(selectedIds, categories, {
      isPreview: opts.isPreview,
      products: opts.products,
      requireProducts: opts.requireProducts,
    }).items;
  }
  if (opts.isPreview) {
    return categories.filter((c) => c.active !== false);
  }
  return categories.filter(
    (c) =>
      categoryStatus(c.id, categories, {
        products: opts.products,
        requireProducts: opts.requireProducts,
      }) === "active"
  );
}

export interface ResolvedProductPickResult<T extends PickerProductLike = PickerProductLike> {
  product: T | null;
  isSample: boolean;
  isMissing: boolean;
  editorNotice: string | null;
}

/**
 * Resolves a single `product_pick` field.
 * Nothing picked -> isSample=true ("Pick a product" in editor).
 * Deleted/draft -> null on live store; isMissing=true with warning in editor.
 */
export function resolvePickedProduct<T extends PickerProductLike>(
  productId: string | null | undefined,
  products: readonly T[],
  opts: { isPreview: boolean; hideSoldOut?: boolean }
): ResolvedProductPickResult<T> {
  const id = cleanStr(productId);
  if (!id) {
    return {
      product: null,
      isSample: true,
      isMissing: false,
      editorNotice: opts.isPreview ? PICK_PRODUCT_LABEL : null,
    };
  }

  const status = productStatus(id, products);
  const found = products.find((p) => p.id === id) ?? null;

  if (status !== "active" || !found) {
    return {
      product: null,
      isSample: false,
      isMissing: true,
      editorNotice: opts.isPreview
        ? status === "draft"
          ? PRODUCT_HIDDEN_WARNING
          : PRODUCT_REMOVED_WARNING
        : null,
    };
  }

  if (opts.hideSoldOut && isProductSoldOutSimple(found)) {
    return {
      product: null,
      isSample: false,
      isMissing: false,
      editorNotice: null,
    };
  }

  return {
    product: found,
    isSample: false,
    isMissing: false,
    editorNotice: null,
  };
}

export interface ResolvedProductListResult<T extends PickerProductLike = PickerProductLike> {
  items: T[];
  isSample: boolean;
  missingIds: string[];
  editorNotice: string | null;
}

/**
 * Resolves a `product_multi` field (ordered array of product ids),
 * optionally filtering out sold-out items and hiding removed/draft items on live stores.
 */
export function resolvePickedProducts<T extends PickerProductLike>(
  productIds: readonly string[] | null | undefined,
  products: readonly T[],
  opts: { isPreview: boolean; hideSoldOut?: boolean }
): ResolvedProductListResult<T> {
  const ids = Array.isArray(productIds)
    ? productIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    : [];

  if (ids.length === 0) {
    return {
      items: [],
      isSample: true,
      missingIds: [],
      editorNotice: opts.isPreview ? PICK_PRODUCT_LABEL : null,
    };
  }

  const byId = new Map(products.map((p) => [p.id, p]));
  const items: T[] = [];
  const missingIds: string[] = [];

  for (const id of ids) {
    const status = productStatus(id, products);
    const prod = byId.get(id);
    if (status !== "active" || !prod) {
      missingIds.push(id);
      continue;
    }
    if (opts.hideSoldOut && isProductSoldOutSimple(prod)) continue;
    items.push(prod);
  }

  return {
    items,
    isSample: false,
    missingIds,
    editorNotice: opts.isPreview && missingIds.length > 0 ? PRODUCT_REMOVED_WARNING : null,
  };
}

const TILE_TITLE_OVERRIDE_KEYS = ["title", "label", "name", "heading"] as const;
const TILE_IMAGE_OVERRIDE_KEYS = ["image", "photo", "imageUrl"] as const;
const TILE_LINK_OVERRIDE_KEYS = ["url", "href", "link", "buttonLink", "ctaLink", "ctaUrl", "linkUrl"] as const;

function extractTileLinkUrl(val: unknown): string {
  if (typeof val === "string") return val.trim();
  if (val && typeof val === "object" && typeof (val as { url?: unknown }).url === "string") {
    return ((val as { url: string }).url).trim();
  }
  return "";
}

function isTileLinkFromCategory(val: unknown, cat: PickerCategory | null): boolean {
  if (!cat) return false;
  if (val && typeof val === "object") {
    const rec = val as { type?: unknown; id?: unknown; url?: unknown };
    if (rec.type === "category" && typeof rec.id === "string" && rec.id.trim() === cat.id) {
      return true;
    }
  }
  const slug = cleanStr(cat.slug);
  if (!slug) return false;
  return extractTileLinkUrl(val) === `/collections/${slug}`;
}

function isTileLinkUntouched(
  curVal: unknown,
  sampleUrls: Set<string>,
  prevCat: PickerCategory | null
): boolean {
  const curUrl = extractTileLinkUrl(curVal);
  return !curUrl || sampleUrls.has(curUrl) || isTileLinkFromCategory(curVal, prevCat);
}

/**
 * Updates a category tile item when the owner picks or clears a category in the editor.
 * - Matches untouched values against ANY default item in `sampleItems` (not just by position)
 *   so reordering or deleting tiles still recognizes sample titles, photos, and links.
 * - On pick: if title or photo is untouched, clears the override to "" so the tile uses the
 *   picked category's name/photo. If the link field is untouched, sets it to a stable category
 *   link reference so LinkPicker displays "<Category> · Category". Custom owner edits are preserved.
 * - On clear: restores the sample title, photo, and link ONLY if all fields are still untouched.
 */
export function applyCategoryPickToTile(
  item: Record<string, unknown>,
  categoryFieldKey: string,
  nextCategoryId: string,
  opts: {
    sampleItem?: Record<string, unknown> | null;
    sampleItems?: Record<string, unknown>[];
    existingItems?: Record<string, unknown>[];
    itemIndex?: number;
    prevCategory?: PickerCategory | null;
    nextCategory?: PickerCategory | null;
  } = {}
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...item, [categoryFieldKey]: nextCategoryId };
  const allSamples: Record<string, unknown>[] =
    opts.sampleItems && opts.sampleItems.length > 0
      ? opts.sampleItems
      : opts.sampleItem
        ? [opts.sampleItem]
        : [];
  const pickRestoreSample = (): Record<string, unknown> | null => {
    const candidates: Record<string, unknown>[] = [];
    if (opts.sampleItem) candidates.push(opts.sampleItem);
    for (const s of allSamples) {
      if (!candidates.includes(s)) candidates.push(s);
    }
    if (candidates.length === 0) return null;
    const siblings = (opts.existingItems ?? []).filter((_, idx) => idx !== opts.itemIndex);
    if (siblings.length === 0) return candidates[0];
    const sampleSignature = (rec: Record<string, unknown>): string => {
      const titles = TILE_TITLE_OVERRIDE_KEYS.map((k) => cleanStr(rec[k]).toLowerCase()).filter(Boolean);
      const images = TILE_IMAGE_OVERRIDE_KEYS.map((k) => cleanStr(rec[k]).toLowerCase()).filter(Boolean);
      return `${titles.join("|")}::${images.join("|")}`;
    };
    const usedSignatures = new Set(siblings.map(sampleSignature).filter((sig) => sig !== "::"));
    const unused = candidates.find((c) => {
      const sig = sampleSignature(c);
      return sig !== "::" && !usedSignatures.has(sig);
    });
    return unused ?? candidates[0];
  };
  const restoreSample = pickRestoreSample();
  const prevCat = opts.prevCategory ?? null;
  const nextCat = opts.nextCategory ?? null;

  const sampleHasKey = (k: string): boolean => allSamples.some((s) => k in s);

  const isTitleUntouched = (k: (typeof TILE_TITLE_OVERRIDE_KEYS)[number]): boolean => {
    const cur = cleanStr(next[k]);
    if (!cur) return true;
    const prevVal = cleanStr(prevCat?.name);
    if (prevVal && cur === prevVal) return true;
    return allSamples.some((s) => {
      const sv = cleanStr(s[k]);
      return Boolean(sv) && cur === sv;
    });
  };

  const isImageUntouched = (k: (typeof TILE_IMAGE_OVERRIDE_KEYS)[number]): boolean => {
    const cur = cleanStr(next[k]);
    if (!cur) return true;
    const prevVal = cleanStr(prevCat?.image_url);
    if (prevVal && cur === prevVal) return true;
    return allSamples.some((s) => {
      const sv = cleanStr(s[k]);
      return Boolean(sv) && cur === sv;
    });
  };

  const sampleUrlsForKey = (k: (typeof TILE_LINK_OVERRIDE_KEYS)[number]): Set<string> => {
    const set = new Set<string>();
    for (const s of allSamples) {
      const u = extractTileLinkUrl(s[k]);
      if (u) set.add(u);
    }
    return set;
  };

  if (!nextCategoryId.trim()) {
    if (!restoreSample) return next;
    const allUntouched =
      TILE_TITLE_OVERRIDE_KEYS.every((k) => (!(k in next) && !sampleHasKey(k)) || isTitleUntouched(k)) &&
      TILE_IMAGE_OVERRIDE_KEYS.every((k) => (!(k in next) && !sampleHasKey(k)) || isImageUntouched(k)) &&
      TILE_LINK_OVERRIDE_KEYS.every(
        (k) => (!(k in next) && !sampleHasKey(k)) || isTileLinkUntouched(next[k], sampleUrlsForKey(k), prevCat)
      );

    if (!allUntouched) return next;

    for (const k of TILE_TITLE_OVERRIDE_KEYS) {
      if (k in restoreSample) next[k] = restoreSample[k];
    }
    for (const k of TILE_IMAGE_OVERRIDE_KEYS) {
      if (k in restoreSample) next[k] = restoreSample[k];
    }
    for (const k of TILE_LINK_OVERRIDE_KEYS) {
      if (k in restoreSample) next[k] = restoreSample[k];
    }
    return next;
  }

  for (const k of TILE_TITLE_OVERRIDE_KEYS) {
    if (!(k in next) && !sampleHasKey(k)) continue;
    if (isTitleUntouched(k)) {
      next[k] = "";
    }
  }

  for (const k of TILE_IMAGE_OVERRIDE_KEYS) {
    if (!(k in next) && !sampleHasKey(k)) continue;
    if (isImageUntouched(k)) {
      next[k] = "";
    }
  }

  if (nextCat) {
    const slug = cleanStr(nextCat.slug);
    const catLink = {
      type: "category" as const,
      id: nextCat.id,
      url: slug ? `/collections/${slug}` : "",
      label: nextCat.name,
    };
    for (const k of TILE_LINK_OVERRIDE_KEYS) {
      if (!(k in next) && !sampleHasKey(k)) continue;
      if (isTileLinkUntouched(next[k], sampleUrlsForKey(k), prevCat)) {
        next[k] = catLink;
      }
    }
  }

  return next;
}
