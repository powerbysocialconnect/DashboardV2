import { BK_SALE_PATH } from "@/themes/beauty-klub/homeAnchors";

const ALL_PRODUCTS = "/collections/all";
const pathOf = (link: unknown): string => String(link ?? "").trim().split(/[?#]/)[0].replace(/(.)\/+$/, "$1");

/** A theme's sample "Sale" link: the demo opens every product, a live store the products really on sale. */
export const isSampleSaleLink = (label: unknown, link: unknown): boolean =>
  String(label ?? "").trim() === "Sale" && pathOf(link) === ALL_PRODUCTS;

/** True when a typed list holds a link that only makes sense during a sale. */
export const hasSaleLink = (rows: Array<Record<string, any>>): boolean =>
  rows.some((row) => isSampleSaleLink(row?.label, row?.link) || pathOf(row?.link) === BK_SALE_PATH);

/** Links typed in a footer: the sale ones only stay while a product is really reduced, and open those products. */
export function liveSaleLinks<T extends Record<string, any>>(rows: T[], hasSale: boolean): T[] {
  return rows.flatMap((row) => {
    const sample = isSampleSaleLink(row?.label, row?.link);
    if (!sample && pathOf(row?.link) !== BK_SALE_PATH) return [row];
    if (!hasSale) return [];
    return [sample ? { ...row, link: BK_SALE_PATH } : row];
  });
}
