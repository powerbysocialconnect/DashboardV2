/**
 * Free-shipping progress bar ("Spend £12.50 to unlock free shipping").
 * Source of truth is the store's `free_over` shipping rate (same engine as checkout);
 * the theme's own threshold is only used when the theme opts into it or the store has no such rate.
 */

export interface FreeBarConfig {
  freeDeliveryEnabled: boolean;
  freeDeliveryThreshold: number;
  freeDeliverySource?: "shipping_rates" | "theme";
  freeDeliveryRemainingMessage: string;
  freeDeliveryUnlockedMessage: string;
}

export interface FreeBarState {
  show: boolean;
  threshold: number;
  remaining: number;
  unlocked: boolean;
  percent: number;
  message: string;
}

export function formatFreeShippingMessage(
  template: string,
  values: { remaining: number; threshold: number },
  format: (n: number) => string
): string {
  return template.replace(/\{amount\}/g, format(values.remaining)).replace(/\{threshold\}/g, format(values.threshold));
}

export function resolveFreeBar(input: {
  config: FreeBarConfig;
  /** From the shipping quote; null when the store has no free_over rate. */
  quoteFree: { threshold: number; remaining: number } | null;
  /** Item subtotal after discounts (fallback path only). */
  subtotal: number;
  format: (n: number) => string;
}): FreeBarState {
  const { config } = input;
  const useRates = (config.freeDeliverySource ?? "shipping_rates") === "shipping_rates" && input.quoteFree !== null;
  const threshold = useRates ? input.quoteFree!.threshold : Math.max(0, Number(config.freeDeliveryThreshold) || 0);
  const remaining = useRates ? input.quoteFree!.remaining : Math.max(0, Math.round((threshold - input.subtotal) * 100) / 100);
  const show = Boolean(config.freeDeliveryEnabled) && threshold > 0;
  const unlocked = remaining <= 0;
  const spent = threshold - remaining;
  const percent = threshold > 0 ? Math.min(100, Math.max(0, Math.round((spent / threshold) * 100))) : 100;
  const message = unlocked
    ? config.freeDeliveryUnlockedMessage
    : formatFreeShippingMessage(config.freeDeliveryRemainingMessage, { remaining, threshold }, input.format);
  return { show, threshold, remaining, unlocked, percent, message };
}
