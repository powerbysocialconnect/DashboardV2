/** Turns a products row into what the stall page, the item page and the cart show. */
import { htmlToPlainText, looksLikeHtml } from "@/lib/products/sanitizeProductHtml";
import { applyStallSaleToPrice, type PublicStallSale, type StallSaleMark } from "./saleDisplay";
import { readStallItemFacts, stallSizeLabel } from "./itemPresets";
import {
  hasOnlySwitchedOffVariants,
  readStallPhotoSets,
  toStallVariants,
  viewStallSelection,
  type StallItemVariant,
  type StallPhotoSets,
  type StallVariantOption,
} from "./variants";

export interface StallItemData {
  id: string;
  handle: string;
  title: string;
  category: string;
  /** A sample item's style reference in the lookbook, such as "FN–02 / Knitwear". */
  ref?: string;
  categoryId?: string | null;
  pricePounds: number;
  /** The price before the sale, only when it is higher. */
  wasPounds: number | null;
  /** Set while a stall-wide sale lowers this price. The badge and the end date come from here. */
  sale?: StallSaleMark;
  postagePounds: number;
  /** "Free postage on this item", only while the stall's plan includes it. */
  freePostage?: boolean;
  postageService: string;
  stock: number;
  oneOfOne: boolean;
  acceptOffers: boolean;
  digital: boolean;
  pinned: boolean;
  sizes: string[];
  colours: string[];
  /** Colour / Size / Storage, in order. Empty when the item has no variants. */
  options?: StallVariantOption[];
  /** Each combination with its own price, stock and photo. Use useStallVariant() to pick one. */
  variants?: StallItemVariant[];
  /** The photos of each colour, when the seller chose them. useStallVariant() shows the right ones. */
  photoSets?: StallPhotoSets;
  /** Variants have different prices: show "From" before pricePounds. */
  priceFrom?: boolean;
  size: string;
  /** "Storage" or "Shoe size" when the seller chose that preset. */
  sizeLabel?: string;
  condition: string;
  facts: Array<{ label: string; value: string }>;
  description: string;
  /** Optional per-item fabric & care text entered by the stall owner. */
  careNotes?: string;
  photos: string[];
  createdAt?: string;
  /** Still the theme's sample item. */
  isDemo?: boolean;
}

/** The pinned item is still the theme's own untouched sample, so the demo's own line and photos fit it. */
export function isSamplePinned(
  item: Pick<StallItemData, "isDemo" | "title" | "size" | "condition"> | null | undefined,
  sample: { pinnedTitle?: string; pinnedSize?: string; pinnedCondition?: string }
): boolean {
  return Boolean(
    item?.isDemo &&
      item.title === text(sample.pinnedTitle) &&
      item.size === text(sample.pinnedSize) &&
      item.condition === text(sample.pinnedCondition)
  );
}

/** The detail rows on the demo's pinned item: its own list, or Format and Pressing for a record sold more than once. */
export function samplePinnedFacts(sample: {
  pinnedFacts?: Array<{ label: string; value: string }>;
  pinnedOneOfOne?: boolean;
  pinnedSize?: string;
  pinnedCondition?: string;
}): Array<{ label: string; value: string }> {
  if (sample.pinnedFacts) return sample.pinnedFacts;
  if (sample.pinnedOneOfOne !== false) return [];
  return [
    { label: "Format", value: text(sample.pinnedSize) },
    { label: "Pressing", value: text(sample.pinnedCondition) },
  ].filter((fact) => fact.value);
}

/** The style reference the demo shows on this untouched sample item, or "" for the owner's items. */
export function sampleItemRef(
  item: Pick<StallItemData, "isDemo" | "title" | "size" | "condition" | "category">,
  sample: { pinnedTitle?: string; pinnedSize?: string; pinnedCondition?: string; pinnedCategory?: string; items?: ReadonlyArray<Record<string, unknown>> }
): string {
  const rows = sample.items ?? [];
  const ref = isSamplePinned(item, sample) ? text(sample.pinnedCategory) : text(rows[sampleRowIndex(item, rows)]?.ref);
  return ref.split("/").pop()?.trim() === item.category ? ref : "";
}

/** The list under the pinned card: the pinned item is not shown a second time, unless it is the only item. */
export function withoutPinned<T extends { id: string }>(items: T[], pinnedId: string | null | undefined): T[] {
  if (!pinnedId || items.length < 2) return items;
  return items.filter((i) => i.id !== pinnedId);
}

/** Where an untouched sample item sits in the theme's own demo list, or -1 for the owner's items. */
export function sampleRowIndex(
  item: Pick<StallItemData, "isDemo" | "title">,
  rows: ReadonlyArray<{ title?: unknown }>
): number {
  return item.isDemo ? rows.findIndex((r) => text(r.title) === item.title) : -1;
}

type Row = Record<string, unknown>;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const plainMultiline = (value: unknown) => {
  const raw = text(value).replace(/\r\n?/g, "\n");
  if (!raw) return "";
  if (!looksLikeHtml(raw)) return raw;
  return htmlToPlainText(
    raw
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|li|h[2-4]|div)>/gi, "\n")
      .replace(/\n/g, "[[LFB_NL]]")
  )
    .replace(/\s*\[\[LFB_NL\]\]\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};
const list = (value: unknown) => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);
const amount = (value: unknown) => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function toStallItem(
  row: object,
  categoryNames?: Map<string, string>,
  saleContext?: { sales: readonly PublicStallSale[]; asOf: string },
  /** The stall the item is in. Without it the item never shows free postage. */
  stall?: { freePostageRules?: boolean; storeCheckout?: unknown } | null
): StallItemData {
  const p = row as Row;
  let price = amount(p.price);
  let was = amount(p.compare_at_price);
  let sale: StallSaleMark | undefined;
  if (saleContext) {
    const applied = applyStallSaleToPrice({
      productId: text(p.id),
      categoryId: text(p.category_id) || null,
      pricePounds: price,
      wasPounds: was > price ? was : null,
      sales: saleContext.sales,
      asOf: saleContext.asOf,
    });
    if (applied) {
      price = applied.pricePounds;
      was = applied.wasPounds;
      sale = applied.mark;
    }
  }
  const variantData = toStallVariants(row, saleContext);
  const hasVariants = variantData.variants.length > 0;
  let priceFrom = false;
  if (hasVariants) {
    // Cards show the cheapest variant a buyer can still get.
    const view = viewStallSelection(variantData, {});
    price = view.pricePounds;
    was = view.wasPounds ?? 0;
    sale = view.sale;
    priceFrom = view.from;
  }
  const size = text(p.size_label);
  const sizeLabel = stallSizeLabel(p.item_preset);
  const digital = p.item_type === "digital";
  const ownFacts = digital ? [] : readStallItemFacts(p.item_facts);
  // A sample item's rows are the demo's rows, complete and with the demo's own labels.
  const facts =
    p.is_demo === true && ownFacts.length > 0
      ? ownFacts
      : ownFacts.length > 0 || (size && sizeLabel !== "Size")
      ? [
          ...ownFacts,
          ...(size ? [{ label: sizeLabel, value: size }] : []),
          ...(text(p.condition) ? [{ label: "Condition", value: text(p.condition) }] : []),
        ]
      : [];
  const listed = list(p.image_urls);
  const photos = listed.length > 0 ? listed : text(p.image_url) ? [text(p.image_url)] : [];
  const careNotes = digital ? "" : plainMultiline(p.care_notes);
  const photoSets = hasVariants ? readStallPhotoSets(p.item_option_photos, variantData.options, photos) : null;
  const stock = hasVariants ? variantData.variants.reduce((sum, v) => sum + v.stock, 0) : hasOnlySwitchedOffVariants(row) ? 0 : Number(p.stock ?? 1);
  return {
    id: text(p.id),
    handle: text(p.handle) || text(p.id),
    title: text(p.name) || "Untitled item",
    category: text(p.category) || categoryNames?.get(text(p.category_id)) || "",
    ...(text(p.category_id) ? { categoryId: text(p.category_id) } : {}),
    pricePounds: price,
    wasPounds: was > price ? was : null,
    ...(sale ? { sale } : {}),
    postagePounds: p.item_type === "digital" ? 0 : amount(p.postage_price),
    ...(!digital && stall?.freePostageRules === true && p.free_postage === true ? { freePostage: true } : {}),
    postageService: text(p.postage_service),
    stock: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0,
    oneOfOne: p.one_of_one === true,
    // Store checkout (a stall that became a store) cannot charge an offer price.
    acceptOffers: p.accept_offers === true && !stall?.storeCheckout,
    digital: p.item_type === "digital",
    pinned: p.pinned === true,
    ...(p.is_demo === true ? { isDemo: true } : {}),
    // The old lists had no stock of their own; variants replace them.
    sizes: hasVariants ? [] : list(p.sizes),
    colours: hasVariants ? [] : list(p.colors),
    ...(hasVariants ? { options: variantData.options, variants: variantData.variants } : {}),
    ...(photoSets ? { photoSets } : {}),
    ...(priceFrom ? { priceFrom } : {}),
    size,
    ...(sizeLabel !== "Size" ? { sizeLabel } : {}),
    condition: text(p.condition),
    facts,
    description: plainMultiline(p.description),
    ...(careNotes ? { careNotes } : {}),
    photos,
    ...(text(p.created_at) ? { createdAt: text(p.created_at) } : {}),
  };
}

/**
 * "More from this stall" on a demo item page: the items a new stall with this theme shows there.
 * Same choice (not the pinned item, sold ones last, three at most) and the same postage as the seeder saves.
 */
export function sampleMoreItems<T extends { title?: unknown; sold?: unknown; postage?: unknown }>(
  sample: { pinnedTitle?: string; pinnedPostage: number },
  rows: T[]
): Array<T & { postage: number }> {
  const pinned = (sample.pinnedTitle ?? "").trim().toLowerCase();
  return rows
    .filter((r) => String(r.title ?? "").trim().toLowerCase() !== pinned)
    .sort((a, b) => Number(a.sold === true) - Number(b.sold === true))
    .slice(0, 3)
    .map((r) => ({ ...r, postage: typeof r.postage === "number" && r.postage > 0 ? r.postage : sample.pinnedPostage }));
}
