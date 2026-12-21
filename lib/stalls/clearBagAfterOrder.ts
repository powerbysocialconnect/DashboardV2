/**
 * Clears a stall's saved browser bag after a confirmed paid checkout return, at most once per order.
 * Reopening the order link later (or refreshing after starting a new bag) must leave the new bag intact.
 */

export interface BagStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function clearOrderMarkerKey(orderId: string): string {
  return `pixeo-stall-cleared-order-${orderId}`;
}

export function stallBagStorageKeys(subdomain: string): string[] {
  const sub = subdomain.trim();
  if (!sub) return [];
  return [
    `pixeo-stall-cart-${sub}`,
    `pixeo-stall-postage-${sub}`,
    `cart_${sub}`,
    `discount_${sub}`,
    `cart_note_${sub}`,
  ];
}

export function isOrderPaidForBagClear(order: {
  status?: string | null;
  paymentStatus?: string | null;
}): boolean {
  const status = String(order.status ?? "").toLowerCase();
  const paymentStatus = String(order.paymentStatus ?? "").toLowerCase();
  if (status === "cancelled" || status === "failed" || paymentStatus === "failed" || paymentStatus === "refunded") {
    return false;
  }
  return status === "paid" || paymentStatus === "paid";
}

export function clearStallBagOnce(input: {
  storage: BagStorageLike | null | undefined;
  orderId: string;
  subdomain: string | null | undefined;
  paidParam: string | null | undefined;
  order: { status?: string | null; paymentStatus?: string | null } | null | undefined;
}): boolean {
  const { storage, orderId, subdomain, paidParam, order } = input;
  if (!storage || paidParam !== "1" || !orderId.trim() || !subdomain?.trim() || !order) {
    return false;
  }
  if (!isOrderPaidForBagClear(order)) {
    return false;
  }

  const marker = clearOrderMarkerKey(orderId.trim());
  try {
    if (storage.getItem(marker) === "1") {
      return false;
    }
    for (const key of stallBagStorageKeys(subdomain)) {
      storage.removeItem(key);
    }
    storage.setItem(marker, "1");
    return true;
  } catch {
    return false;
  }
}
