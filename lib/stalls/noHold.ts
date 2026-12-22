/**
 * Stalls whose payout goes to the seller as soon as the buyer pays, instead of waiting for delivery.
 * Agreed with the founder one stall at a time. It lives in code on purpose, so no owner can switch it on.
 * Refunds, problems, returns, disputes and frozen payouts still stop a payout, as on every other stall.
 */
const NO_HOLD_STALL_IDS = new Set([
  "9b5469b4-ddaf-4f41-b3de-b7ace2b74e54", // Lafamousboutique
]);

export const noHoldStallIds = (): string[] => [...NO_HOLD_STALL_IDS];

export const isNoHoldStall = (storeId: string | null | undefined): boolean =>
  Boolean(storeId && NO_HOLD_STALL_IDS.has(storeId));
