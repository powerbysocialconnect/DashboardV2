/**
 * What a stall item page shows for the options picked so far, and the cart line that follows from it.
 * Works for items with variants (own price, stock and photo) and for older items with plain size and colour
 * lists, so every stall theme has one path. No React here; components use useStallVariant().
 */
import type { StallItemData } from "./item";
import type { StallSaleMark } from "./saleDisplay";
import {
  photosOfValue,
  initialStallSelection,
  isStallValueAvailable,
  pickStallValue,
  viewStallSelection,
  type StallSelection,
  type StallVariantData,
} from "./variants";

export interface StallAcceptedOffer {
  pricePence: number;
  expiresAt: string;
  token: string;
  /** The Colour / Size the seller agreed the price for. */
  variantId?: string | null;
}

export interface StallChoiceOption {
  name: string;
  values: Array<{ value: string; picked: boolean; soldOut: boolean }>;
}

export interface StallChoiceView {
  options: StallChoiceOption[];
  /** The first option still to pick, or null. */
  missing: string | null;
  /** Null when the item has no variants or the choice is not complete. */
  variantId: string | null;
  /** "Clay / S" */
  label: string;
  pricePounds: number;
  wasPounds: number | null;
  sale?: StallSaleMark;
  /** Show "From" before the price: what is left to pick changes it. */
  from: boolean;
  stock: number;
  sold: boolean;
  stockLabel: string;
  /** The photos of the picked colour when it has its own, else the item photos. */
  photos: string[];
  /** Which photo belongs to this choice, or -1 to leave the gallery where it is. */
  photoIndex: number;
  /** The accepted offer, only while the variant it was agreed for is picked. */
  offer: StallAcceptedOffer | null;
}

export interface StallChoiceCartLine {
  id: string;
  variantId?: string;
  name: string;
  pricePounds: number;
  postagePounds: number;
  image: string;
  meta: string;
  quantity: number;
  oneOfOne: boolean;
  stock: number;
  digital: boolean;
  freePostage?: boolean;
  offerToken?: string;
  offerExpiresAt?: string;
}

const variantData = (item: StallItemData): StallVariantData | null =>
  item.variants?.length && item.options?.length ? { options: item.options, variants: item.variants } : null;

/** The older lists. They never had stock of their own. */
const plainOptions = (item: StallItemData) =>
  [
    { name: "Size", values: item.sizes },
    { name: "Colour", values: item.colours },
  ].filter((o) => o.values.length > 0);

export function startStallChoice(item: StallItemData, variantId?: string | null): StallSelection {
  const data = variantData(item);
  if (data) return initialStallSelection(data, variantId);
  return Object.fromEntries(plainOptions(item).filter((o) => o.values.length === 1).map((o) => [o.name, o.values[0]]));
}

export function pickStallChoice(item: StallItemData, selection: StallSelection, option: string, value: string): StallSelection {
  const data = variantData(item);
  return data ? pickStallValue(data, selection, option, value) : { ...selection, [option]: value };
}

/** What the gallery shows. A colour without photos of its own shows the ones that belong to no colour. */
function choicePhotos(item: StallItemData, selection: StallSelection, variantImage: string) {
  const sets = item.photoSets;
  const picked = sets ? selection[sets.option] : undefined;
  if (sets && picked) {
    const taken = new Set(Object.values(sets.photos).flat());
    const shared = item.photos.filter((src) => !taken.has(src));
    return { photos: photosOfValue(sets, picked) ?? (shared.length > 0 ? shared : item.photos), photoIndex: 0 };
  }
  const photos = [...item.photos];
  for (const variant of item.variants ?? []) {
    if (variant.image && !photos.includes(variant.image)) photos.push(variant.image);
  }
  return { photos, photoIndex: variantImage ? photos.indexOf(variantImage) : -1 };
}

export function viewStallChoice(
  item: StallItemData,
  selection: StallSelection,
  acceptedOffer: StallAcceptedOffer | null = null
): StallChoiceView {
  const data = variantData(item);
  const view = data ? viewStallSelection(data, selection) : null;
  const variantId = view?.variant?.id ?? null;
  const offer = acceptedOffer && (acceptedOffer.variantId ?? null) === variantId && (!data || variantId) ? acceptedOffer : null;

  const itemPrice = view ? view.pricePounds : item.pricePounds;
  const { photos, photoIndex } = choicePhotos(item, selection, view?.image ?? "");
  const plain = plainOptions(item);
  const stock = view ? view.stock : item.stock;
  const sale = view ? view.sale : item.sale;
  const sold = stock <= 0;
  const stockLabel = sold
    ? view?.variant && item.stock > 0
      ? "Sold out"
      : "Sold"
    : item.oneOfOne || stock === 1
      ? "1 available"
      : view?.variant && stock <= 5
        ? `${stock} available`
        : "In stock";

  return {
    options: data
      ? data.options.map((o) => ({
          name: o.name,
          values: o.values.map((value) => ({
            value,
            picked: selection[o.name] === value,
            soldOut: !isStallValueAvailable(data, selection, o.name, value),
          })),
        }))
      : plain.map((o) => ({
          name: o.name,
          values: o.values.map((value) => ({ value, picked: selection[o.name] === value, soldOut: false })),
        })),
    missing: view ? view.missing : (plain.find((o) => !selection[o.name])?.name ?? null),
    variantId,
    label: view?.variant?.label ?? "",
    pricePounds: offer ? offer.pricePence / 100 : itemPrice,
    wasPounds: offer ? itemPrice : view ? view.wasPounds : item.wasPounds,
    ...(sale && !offer ? { sale } : {}),
    from: Boolean(view?.from),
    stock,
    sold,
    stockLabel,
    photos,
    photoIndex,
    offer,
  };
}

/** "Pick a colour first." or "" when the choice is complete. */
export function stallChoicePrompt(view: StallChoiceView): string {
  if (!view.missing) return "";
  const name = view.missing.toLowerCase();
  return `Pick ${/^[aeiou]/.test(name) ? "an" : "a"} ${name} first.`;
}

/** The cart line for a complete choice. The server reads price and stock again from the variant id. */
export function stallCartLine(item: StallItemData, selection: StallSelection, view: StallChoiceView): StallChoiceCartLine {
  const { Size: size = "", Colour: colour = "" } = view.variantId ? {} : selection;
  const meta = view.variantId
    ? [view.label, item.condition]
    : [size || item.size ? `${item.sizeLabel && !size ? item.sizeLabel : "Size"} ${size || item.size}` : "", colour, item.condition];
  return {
    id: view.variantId ? `${item.id}|${view.variantId}` : [item.id, size, colour].filter(Boolean).join("|"),
    ...(view.variantId ? { variantId: view.variantId } : {}),
    name: item.title,
    pricePounds: view.pricePounds,
    postagePounds: item.postagePounds,
    image: view.photos[view.photoIndex >= 0 ? view.photoIndex : 0] ?? "",
    meta: meta.filter(Boolean).join(" · "),
    quantity: 1,
    oneOfOne: item.oneOfOne,
    // An offer is for one item.
    stock: view.offer ? 1 : view.stock,
    digital: item.digital,
    ...(item.freePostage ? { freePostage: true } : {}),
    ...(view.offer ? { offerToken: view.offer.token, offerExpiresAt: view.offer.expiresAt } : {}),
  };
}
