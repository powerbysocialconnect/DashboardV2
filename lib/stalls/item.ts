/** Turns a products row into what the stall page, the item page and the cart show. */
import { htmlToPlainText } from "@/lib/products/sanitizeProductHtml";
import { applyStallSaleToPrice, type PublicStallSale, type StallSaleMark } from "./saleDisplay";

export interface StallItemData {
  id: string;
  handle: string;
  title: string;
  category: string;
  categoryId?: string | null;
  pricePounds: number;
  /** The price before the sale, only when it is higher. */
  wasPounds: number | null;
  /** Set while a stall-wide sale lowers this price. The badge and the end date come from here. */
  sale?: StallSaleMark;
  postagePounds: number;
  postageService: string;
  stock: number;
  oneOfOne: boolean;
  acceptOffers: boolean;
  digital: boolean;
  pinned: boolean;
  sizes: string[];
  colours: string[];
  size: string;
  condition: string;
  facts: Array<{ label: string; value: string }>;
  description: string;
  photos: string[];
  createdAt?: string;
}

type Row = Record<string, unknown>;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const list = (value: unknown) => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);
const amount = (value: unknown) => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function toStallItem(
  row: object,
  categoryNames?: Map<string, string>,
  saleContext?: { sales: readonly PublicStallSale[]; asOf: string }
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
  const photos = list(p.image_urls);
  const stock = Number(p.stock ?? 1);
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
    postageService: text(p.postage_service),
    stock: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0,
    oneOfOne: p.one_of_one === true,
    acceptOffers: p.accept_offers === true,
    digital: p.item_type === "digital",
    pinned: p.pinned === true,
    sizes: list(p.sizes),
    colours: list(p.colors),
    size: text(p.size_label),
    condition: text(p.condition),
    facts: [],
    description: htmlToPlainText(text(p.description)),
    photos: photos.length > 0 ? photos : text(p.image_url) ? [text(p.image_url)] : [],
    ...(text(p.created_at) ? { createdAt: text(p.created_at) } : {}),
  };
}
