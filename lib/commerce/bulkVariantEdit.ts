/** Bulk actions for the variants grid. Pure; returns new rows. */
import { roundMoney } from "./pricing";

export type BulkVariantAction =
  | { kind: "set_price"; value: number }
  | { kind: "adjust_price_percent"; value: number }
  | { kind: "set_stock"; value: number }
  | { kind: "adjust_stock"; value: number }
  | { kind: "set_sale_price"; value: number }
  | { kind: "clear_sale_price" }
  | { kind: "set_active"; value: boolean };

interface BulkRow {
  price?: number | null;
  stock?: number;
  sale_price?: number | null;
  active?: boolean;
  [extra: string]: unknown;
}

const money = (n: number) => Math.max(0, roundMoney(n));
const units = (n: number) => Math.max(0, Math.trunc(n));

/**
 * `basePrice` is the product price: a row with an empty price uses it (as checkout does).
 * When neither exists, price-based actions leave the row alone instead of computing from 0.
 */
export function applyBulkVariantEdit<T extends BulkRow>(
  rows: T[],
  selected: number[],
  action: BulkVariantAction,
  basePrice: number | null = null
): T[] {
  const pick = new Set(selected);
  return rows.map((row, i) => {
    if (!pick.has(i)) return row;
    const own = row.price === null || row.price === undefined || !Number.isFinite(Number(row.price)) ? null : Number(row.price);
    const baseNum = basePrice === null || basePrice === undefined ? NaN : Number(basePrice);
    const base = Number.isFinite(baseNum) && baseNum > 0 ? baseNum : null;
    const price = own ?? base;
    switch (action.kind) {
      case "set_price":
        return { ...row, price: money(action.value) };
      case "adjust_price_percent":
        if (price === null) return row;
        return { ...row, price: money(price * (1 + action.value / 100)) };
      case "set_stock":
        return { ...row, stock: units(action.value) };
      case "adjust_stock":
        return { ...row, stock: units(Number(row.stock ?? 0) + action.value) };
      case "set_sale_price": {
        const sale = money(action.value);
        // A sale price must be lower than the price; leave rows where it would not be.
        return price !== null && sale < price ? { ...row, sale_price: sale } : row;
      }
      case "clear_sale_price":
        return { ...row, sale_price: null };
      case "set_active":
        return { ...row, active: action.value };
    }
  });
}
