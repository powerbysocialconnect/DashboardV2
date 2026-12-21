/**
 * Variants of a stall item (Colour / Size / Storage), read from the same tables stores use.
 * One place for: turning rows into what a stall theme shows, picking options, and what checkout,
 * discount codes and offers charge. Pure, so it runs in the browser and on the server.
 */
import { applyStallSaleToPrice, type PublicStallSale, type StallSaleMark } from "./saleDisplay";

/** Nested select for any products query that needs variants. */
export const STALL_VARIANT_SELECT =
  "product_option_groups(id, name, position, product_option_values(id, value, position)), product_variants(id, price, compare_at_price, stock, image_url, active, position, product_variant_options(product_option_values(id, value, option_group_id)))";

export interface StallVariantOption {
  /** "Colour", "Size", "Storage" or the owner's own name. */
  name: string;
  values: string[];
}

export interface StallItemVariant {
  id: string;
  /** { Colour: "Clay", Size: "S" } */
  options: Record<string, string>;
  /** "Clay / S" */
  label: string;
  pricePounds: number;
  wasPounds: number | null;
  sale?: StallSaleMark;
  stock: number;
  /** This variant's own photo, or "" to keep the item photos. */
  image: string;
}

export interface StallVariantData {
  options: StallVariantOption[];
  variants: StallItemVariant[];
}

export interface RawStallVariant {
  id: string;
  options: Record<string, string>;
  label: string;
  /** What this variant costs before any stall sale, in the main unit. */
  price: number;
  compareAt: number | null;
  stock: number;
  image: string;
}

/** The photos of each colour. `option` is the option that changes the photos, such as "Colour". */
export interface StallPhotoSets {
  option: string;
  /** { Pink: ["https://...", ...] }, each list in the order of the item photos. */
  photos: Record<string, string[]>;
}

type Row = Record<string, unknown>;
const rows = (value: unknown): Row[] => (Array.isArray(value) ? (value.filter((v) => v && typeof v === "object") as Row[]) : []);
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const byPosition = (a: Row, b: Row) => Number(a.position ?? 0) - Number(b.position ?? 0);
const amount = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/**
 * Reads products.item_option_photos. Photos that left the item, options that are gone and empty sets are left
 * out, so nothing points at a photo the seller removed. Null when no colour has photos of its own.
 */
export function readStallPhotoSets(raw: unknown, options: StallVariantOption[], itemPhotos: string[]): StallPhotoSets | null {
  const body = (raw && typeof raw === "object" ? raw : {}) as Row;
  const option = options.find((o) => o.name === text(body.option));
  const sent = (body.photos && typeof body.photos === "object" ? body.photos : {}) as Row;
  if (!option) return null;
  const photos: Array<[string, string[]]> = [];
  for (const value of option.values) {
    const own = Object.hasOwn(sent, value) ? sent[value] : null;
    const set = Array.isArray(own) ? itemPhotos.filter((src) => own.includes(src)) : [];
    if (set.length > 0) photos.push([value, set]);
  }
  return photos.length > 0 ? { option: option.name, photos: Object.fromEntries(photos) } : null;
}

/** A value's own photos. Sellers name values, so "constructor" must not find a built-in. */
export const photosOfValue = (sets: StallPhotoSets, value: string): string[] | undefined =>
  Object.hasOwn(sets.photos, value) ? sets.photos[value] : undefined;

/** The item has options, but every one is switched off: nothing can be sold, not even the plain item. */
export function hasOnlySwitchedOffVariants(product: object): boolean {
  const p = product as Row;
  return (
    rows(p.product_option_groups).length > 0 &&
    rows(p.product_variants).length > 0 &&
    readStallVariants(product).variants.length === 0
  );
}

/** The active, complete variants of a products row. Empty when the item has none. */
export function readStallVariants(product: object): { options: StallVariantOption[]; variants: RawStallVariant[] } {
  const p = product as Row;
  const groups = rows(p.product_option_groups).sort(byPosition);
  const groupOf = new Map(groups.map((g) => [text(g.id), text(g.name)]));
  const names = groups.map((g) => text(g.name)).filter(Boolean);
  if (names.length === 0) return { options: [], variants: [] };

  const itemPrice = amount(p.price) ?? 0;
  const itemWas = amount(p.compare_at_price);
  const variants = rows(p.product_variants)
    .filter((v) => v.active !== false)
    .sort(byPosition)
    .flatMap((v): RawStallVariant[] => {
      const options: Record<string, string> = {};
      for (const link of rows(v.product_variant_options)) {
        const value = link.product_option_values as Row | null;
        const name = groupOf.get(text(value?.option_group_id));
        if (name && text(value?.value)) options[name] = text(value?.value);
      }
      // A leftover from before an option was added cannot be picked, so it cannot be sold.
      if (names.some((name) => !options[name])) return [];
      const own = amount(v.price);
      const price = own ?? itemPrice;
      const ownWas = amount(v.compare_at_price);
      // The item's old price only belongs to variants that sell at the item's price.
      const was = ownWas ?? (price === itemPrice ? itemWas : null);
      return [
        {
          id: text(v.id),
          options,
          label: names.map((name) => options[name]).join(" / "),
          price,
          compareAt: was !== null && was > price ? was : null,
          stock: Math.max(0, Math.floor(Number(v.stock ?? 0)) || 0),
          image: text(v.image_url),
        },
      ];
    });
  if (variants.length === 0) return { options: [], variants: [] };

  const options = groups
    .map((g) => {
      const name = text(g.name);
      const used = new Set(variants.map((v) => v.options[name]));
      return {
        name,
        values: rows(g.product_option_values).sort(byPosition).map((v) => text(v.value)).filter((v) => used.has(v)),
      };
    })
    .filter((g) => g.name);
  return { options, variants };
}

/** What a stall theme shows: the same variants with the stall-wide sale applied to each price. */
export function toStallVariants(
  product: object,
  saleContext?: { sales: readonly PublicStallSale[]; asOf: string }
): StallVariantData {
  const p = product as Row;
  const { options, variants } = readStallVariants(product);
  return {
    options,
    variants: variants.map((v) => {
      const applied = saleContext
        ? applyStallSaleToPrice({
            productId: text(p.id),
            categoryId: text(p.category_id) || null,
            pricePounds: v.price,
            wasPounds: v.compareAt,
            sales: saleContext.sales,
            asOf: saleContext.asOf,
          })
        : null;
      return {
        id: v.id,
        options: v.options,
        label: v.label,
        pricePounds: applied ? applied.pricePounds : v.price,
        wasPounds: applied ? applied.wasPounds : v.compareAt,
        ...(applied ? { sale: applied.mark } : {}),
        stock: v.stock,
        image: v.image,
      };
    }),
  };
}

// ---- Picking ----------------------------------------------------------------------------------

export type StallSelection = Record<string, string>;

const matches = (variant: StallItemVariant, selection: StallSelection, upTo: string[]) =>
  upTo.every((name) => !selection[name] || variant.options[name] === selection[name]);

export function findStallVariant(data: StallVariantData, selection: StallSelection): StallItemVariant | null {
  if (data.options.length === 0 || data.options.some((o) => !selection[o.name])) return null;
  return data.variants.find((v) => data.options.every((o) => v.options[o.name] === selection[o.name])) ?? null;
}

/**
 * Can this value be picked? Looks only at the options above it, so a buyer can always move to another
 * colour, and a size that is gone in the chosen colour is shown as sold out.
 */
export function isStallValueAvailable(
  data: StallVariantData,
  selection: StallSelection,
  optionName: string,
  value: string
): boolean {
  const at = data.options.findIndex((o) => o.name === optionName);
  const above = data.options.slice(0, Math.max(0, at)).map((o) => o.name);
  return data.variants.some((v) => v.stock > 0 && v.options[optionName] === value && matches(v, selection, above));
}

/** Pick a value. Choices below it that are sold out with the new value are cleared. */
export function pickStallValue(
  data: StallVariantData,
  selection: StallSelection,
  optionName: string,
  value: string
): StallSelection {
  const next: StallSelection = { ...selection, [optionName]: value };
  const at = data.options.findIndex((o) => o.name === optionName);
  for (const option of data.options.slice(at + 1)) {
    const chosen = next[option.name];
    if (chosen && !isStallValueAvailable(data, next, option.name, chosen)) delete next[option.name];
  }
  return next;
}

/**
 * Where the picker starts: the variant of an accepted offer, else the first colour that is in stock
 * (so the price and photo match), leaving the size for the buyer. A lone value is always picked.
 */
export function initialStallSelection(data: StallVariantData, variantId?: string | null): StallSelection {
  const wanted = variantId ? data.variants.find((v) => v.id === variantId) : undefined;
  if (wanted) return { ...wanted.options };
  const first = data.variants.find((v) => v.stock > 0) ?? data.variants[0];
  if (!first) return {};
  const selection: StallSelection = {};
  data.options.forEach((option, index) => {
    if (option.values.length === 1 || (index === 0 && data.options.length > 1)) {
      selection[option.name] = first.options[option.name];
    }
  });
  return selection;
}

/** Price, stock and photo for what is picked so far. */
export interface StallVariantView {
  variant: StallItemVariant | null;
  /** The first option still to pick, or null. */
  missing: string | null;
  pricePounds: number;
  wasPounds: number | null;
  sale?: StallSaleMark;
  /** More than one price is still possible: show "From". */
  from: boolean;
  stock: number;
  image: string;
}

export function viewStallSelection(data: StallVariantData, selection: StallSelection): StallVariantView {
  const names = data.options.map((o) => o.name);
  const variant = findStallVariant(data, selection);
  const possible = variant ? [variant] : data.variants.filter((v) => matches(v, selection, names));
  const inStock = possible.filter((v) => v.stock > 0);
  const pool = inStock.length > 0 ? inStock : possible.length > 0 ? possible : data.variants;
  const cheapest = pool.reduce((low, v) => (v.pricePounds < low.pricePounds ? v : low), pool[0]);
  return {
    variant,
    missing: names.find((name) => !selection[name]) ?? null,
    pricePounds: cheapest?.pricePounds ?? 0,
    wasPounds: cheapest?.wasPounds ?? null,
    ...(cheapest?.sale ? { sale: cheapest.sale } : {}),
    from: pool.some((v) => v.pricePounds !== cheapest.pricePounds),
    stock: possible.reduce((sum, v) => sum + v.stock, 0),
    // Only when everything still possible shares one photo: a size alone does not choose a colour.
    image: possible.length > 0 && possible.every((v) => v.image === possible[0].image) ? possible[0].image : "",
  };
}

// ---- Server ------------------------------------------------------------------------------------

export type StallLineVariant =
  | {
      ok: true;
      /** Null for an item without variants. */
      variantId: string | null;
      label: string;
      priceMinor: number;
      compareAtMinor: number | null;
      stock: number;
      image: string | null;
    }
  | { ok: false; code: "VARIANT_REQUIRED" | "VARIANT_UNAVAILABLE"; error: string };

const minor = (value: number) => Math.round(value * 100);

/**
 * The one answer to "what does this cart line cost, and how many are left?" for checkout, discount codes
 * and offers. The variant must be an active one of this very product; its price never comes from the cart.
 */
export function resolveStallLineVariant(product: object, variantId: unknown): StallLineVariant {
  const p = product as Row;
  const name = text(p.name) || "this item";
  const wanted = typeof variantId === "string" ? variantId.trim() : "";
  const { variants } = readStallVariants(product);
  if (variants.length === 0) {
    // An item whose options were all removed is a plain item again; its ordered variants stay, switched off.
    if (wanted || hasOnlySwitchedOffVariants(product)) {
      return {
        ok: false,
        code: "VARIANT_UNAVAILABLE",
        error: wanted
          ? `The option you picked for "${name}" is no longer available. Remove it from your cart and add it again.`
          : `"${name}" is not available right now. Remove it from your cart to check out.`,
      };
    }
    const price = amount(p.price) ?? 0;
    const was = amount(p.compare_at_price);
    const stock = p.stock === null || p.stock === undefined ? 1 : Number(p.stock);
    return {
      ok: true,
      variantId: null,
      label: "",
      priceMinor: minor(price),
      compareAtMinor: was !== null && was > price ? minor(was) : null,
      stock: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0,
      image: null,
    };
  }
  if (!wanted) {
    return {
      ok: false,
      code: "VARIANT_REQUIRED",
      error: `"${name}" now comes in options. Remove it from your cart, pick the one you want and add it again.`,
    };
  }
  const variant = variants.find((v) => v.id === wanted);
  if (!variant) {
    return {
      ok: false,
      code: "VARIANT_UNAVAILABLE",
      error: `The option you picked for "${name}" is no longer available. Remove it from your cart and add it again.`,
    };
  }
  return {
    ok: true,
    variantId: variant.id,
    label: variant.label,
    priceMinor: minor(variant.price),
    compareAtMinor: variant.compareAt !== null ? minor(variant.compareAt) : null,
    stock: variant.stock,
    image: variant.image || null,
  };
}
