import { roundMoney } from "../commerce/pricing";

/** Amount a validated discount takes off an item subtotal (never more than the subtotal). */
export function discountAmount(
  discount: { type: string; value: number | string | null; percentage?: number | string | null; amount?: number | string | null },
  subtotal: number
): number {
  if (!(subtotal > 0)) return 0;
  const value = Number(discount.value ?? (discount.type === "fixed" ? discount.amount : discount.percentage) ?? 0) || 0;
  if (value <= 0) return 0;
  const off = discount.type === "fixed" ? value : (subtotal * Math.min(value, 100)) / 100;
  return Math.min(subtotal, roundMoney(off));
}
