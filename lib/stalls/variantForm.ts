/**
 * The options and variants of an item while the seller edits them. Built on the store variant
 * grid (components/dashboard/products/variantsData), so both editors keep typed rows the same way.
 */
import {
  EMPTY_VARIANTS,
  replanRows,
  variantsError,
  type VariantGridRow,
  type VariantGroup,
  type VariantsState,
} from "@/components/dashboard/products/variantsData";
import { MAX_STALL_PRICE, type StallVariantInput } from "@/lib/stalls/itemInput";
import { photosOfValue, readStallPhotoSets, readStallVariants } from "@/lib/stalls/variants";

type SavedRow = {
  product_option_groups?: Array<{ id: string; name: string; position?: number | null; product_option_values?: Array<{ value: string; position?: number | null }> | null }> | null;
  product_variants?: Array<{ id: string; price: number | null; stock: number | null; image_url: string | null }> | null;
  item_option_photos?: unknown;
  image_url?: string | null;
  image_urls?: string[] | null;
  sizes?: string[] | null;
  colors?: string[] | null;
};

const FRESH = "fresh";

/** The photos of this row's colour. Every row of one colour has the same list. */
export const rowPhotos = (row: VariantGridRow | undefined): string[] => {
  const photos = (row as { photos?: unknown } | undefined)?.photos;
  return Array.isArray(photos) ? photos : row?.image_url ? [row.image_url] : [];
};

/** Puts photos on a row. image_url keeps the first, which is what the shared grid checks for unsaved work. */
export const withPhotos = (row: VariantGridRow, photos: string[]): VariantGridRow => ({ ...row, photos, image_url: photos[0] ?? null });

/** Applies new options. New rows start with an empty price (the item price) and an empty stock to fill in. */
export function planStallVariants(state: VariantsState, groups: VariantGroup[]): VariantsState {
  const next = replanRows(state, groups, { price: null, [FRESH]: true });
  const photoGroup = photoOption(groups);
  const photoOf = new Map<string, string[]>();
  if (photoGroup) {
    for (const row of [...next.rows, ...state.rows]) {
      const value = row.options[photoGroup.name.trim()];
      if (value && rowPhotos(row).length > 0 && !photoOf.has(value)) photoOf.set(value, rowPhotos(row));
    }
  }
  return {
    ...next,
    rows: next.rows.map((row) => {
      if (!row[FRESH]) return row;
      const { [FRESH]: _fresh, ...rest } = row;
      const photos = photoGroup ? photoOf.get(rest.options[photoGroup.name.trim()]) : undefined;
      return withPhotos({ ...(rest as VariantGridRow), stock: undefined }, photos ?? []);
    }),
  };
}

/** The option that changes the photo: the colour, else the first option. */
export function photoOption(groups: VariantGroup[]): VariantGroup | null {
  const ready = groups.filter((g) => g.name.trim() && g.values.length > 0);
  return ready.find((g) => /colou?r/i.test(g.name)) ?? ready[0] ?? null;
}

const group = (key: string, id: string | null, name: string, values: string[]): VariantGroup => ({
  key,
  id,
  name,
  attributeId: null,
  values: values.map((value) => ({ value, attributeValueId: null })),
});

/** The saved options of an item. Old size and colour lists come in as options with no stock yet. */
export function stallVariantsFromItem(item: SavedRow | undefined): { state: VariantsState; legacy: boolean } {
  if (!item) return { state: EMPTY_VARIANTS, legacy: false };
  const saved = readStallVariants(item);
  if (saved.variants.length > 0) {
    const byName = new Map((item.product_option_groups ?? []).map((g) => [g.name.trim(), g]));
    const raw = new Map((item.product_variants ?? []).map((v) => [v.id, v]));
    const groups = saved.options.map((o) => {
      const id = byName.get(o.name)?.id ?? null;
      return group(id ?? o.name, id, o.name, o.values);
    });
    const itemPhotos = item.image_urls?.length ? item.image_urls : item.image_url ? [item.image_url] : [];
    const sets = readStallPhotoSets(item.item_option_photos, saved.options, itemPhotos);
    const rows = saved.variants.map((v) =>
      withPhotos(
        { id: v.id, options: v.options, price: raw.get(v.id)?.price ?? null, stock: v.stock, image_url: null, active: true },
        sets ? photosOfValue(sets, v.options[sets.option]) ?? [] : v.image ? [v.image] : []
      )
    );
    return { state: planStallVariants({ groups: [], rows, overLimit: null, stash: {} }, groups), legacy: false };
  }
  const groups = [
    ...(item.colors?.length ? [group("legacy-colour", null, "Colour", item.colors)] : []),
    ...(item.sizes?.length ? [group("legacy-size", null, "Size", item.sizes)] : []),
  ];
  return groups.length > 0
    ? { state: planStallVariants(EMPTY_VARIANTS, groups), legacy: true }
    : { state: EMPTY_VARIANTS, legacy: false };
}

export const stallVariantLabel = (row: VariantGridRow, groups: VariantGroup[]) =>
  groups.map((g) => row.options[g.name.trim()]).filter(Boolean).join(" / ");

/** What stops a save, in the seller's words, or null. */
export function stallVariantsProblem(state: VariantsState): string | null {
  const general = variantsError(state);
  if (general) return general;
  for (const row of state.rows) {
    const label = stallVariantLabel(row, state.groups);
    if (row.price !== null && row.price !== undefined && Number(row.price) <= 0) {
      return `Enter a price above 0 for ${label}, or leave it empty to use the item price.`;
    }
    if (Number(row.price) > MAX_STALL_PRICE) return `The highest price is ${MAX_STALL_PRICE.toLocaleString("en-GB")}.`;
    if (row.stock === null || row.stock === undefined) return `Enter how many ${label} you have. Use 0 for sold out.`;
  }
  return null;
}

/** What the item API expects in "variants". */
export function stallVariantsPayload(state: VariantsState) {
  const groups = state.groups.filter((g) => g.name.trim() && g.values.length > 0);
  const byPhoto = photoOption(groups);
  const option = byPhoto?.name.trim() ?? "";
  return {
    photoSets: byPhoto
      ? {
          option,
          photos: Object.fromEntries(
            byPhoto.values.map((v) => [v.value.trim(), rowPhotos(state.rows.find((r) => r.options[option] === v.value.trim()))])
          ),
        }
      : null,
    groups: groups.map((g) => ({ id: g.id ?? null, name: g.name.trim(), values: g.values.map((v) => ({ value: v.value.trim() })) })),
    variants: groups.length === 0
      ? []
      : state.rows.map((r) => ({
          id: r.id ?? null,
          options: r.options,
          price: r.price ?? null,
          stock: r.stock ?? null,
          image_url: r.image_url ?? null,
        })),
  };
}

export const totalStallStock = (state: VariantsState) => state.rows.reduce((sum, r) => sum + (Number(r.stock) || 0), 0);



/** The options an item has now and the ones about to be saved, in the same shape and without row ids. */
export function stallVariantsChange(row: object, next: StallVariantInput): { before: unknown; after: unknown } {
  const shape = (v: {
    photoSets: { option: string; photos: Record<string, string[]> } | null;
    groups: Array<{ name: string; values: Array<{ value: string }> }>;
    variants: Array<{ options: Record<string, string>; price: number | null; stock: number | null; image_url: string | null }>;
  }) => ({
    groups: v.groups.map((g) => ({ name: g.name, values: g.values.map((x) => x.value) })),
    variants: v.variants.map((r) => ({
      options: r.options,
      price: r.price === null ? null : Number(r.price),
      stock: Number(r.stock ?? 0),
      image: r.image_url,
    })),
    photos: v.photoSets?.photos ?? null,
  });
  const saved = stallVariantsFromItem(row as SavedRow);
  // Old size and colour lists are products columns, which the caller compares itself.
  const before = saved.legacy ? EMPTY_VARIANTS : saved.state;
  return { before: shape(stallVariantsPayload(before)), after: shape(next) };
}
