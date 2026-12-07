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

export function applyBulkVariantEdit<T extends BulkRow>(rows: T[], selected: number[], action: BulkVariantAction): T[] {
  const pick = new Set(selected);
  return rows.map((row, i) => {
    if (!pick.has(i)) return row;
    const price = Number(row.price ?? 0);
    switch (action.kind) {
      case "set_price":
        return { ...row, price: money(action.value) };
      case "adjust_price_percent":
        return { ...row, price: money(price * (1 + action.value / 100)) };
      case "set_stock":
        return { ...row, stock: units(action.value) };
      case "adjust_stock":
        return { ...row, stock: units(Number(row.stock ?? 0) + action.value) };
      case "set_sale_price": {
        const sale = money(action.value);
        // A sale price must be lower than the price; leave rows where it would not be.
        return sale < price ? { ...row, sale_price: sale } : row;
      }
      case "clear_sale_price":
        return { ...row, sale_price: null };
      case "set_active":
        return { ...row, active: action.value };
    }
  });
}
