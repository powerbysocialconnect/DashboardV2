import { normalizePlanSlug } from "../billing/resolveStorePlan";

/** The add-on itself is defined and charged by pixeocommerce.com (register app). */
export const DOMAIN_ADDON_SLUG = "custom-domain-1yr";
export const DOMAIN_PRICE_GBP = 15;
export const INCLUDED_DOMAIN_NOTE_PREFIX = "[domain] Included domain requested: ";

/** Endings the flat first-year price covers. Others can cost us more than we charge. */
const DOMAIN_ENDINGS = ["co.uk", "com", "uk"];

export type DomainOffer =
  | { state: "buy" }
  | { state: "included" }
  | { state: "check_plan" }
  | { state: "needs_plan" }
  | { state: "awaiting_name"; purchaseId: string }
  | { state: "requested"; domain: string | null };

export interface DomainPurchaseRow {
  id: string;
  status: string;
  details: { domain?: unknown } | null;
}

export function resolveDomainOffer({
  subscriptionPlan,
  subscriptionStatus,
  subscriptionFrequency,
  subscriptionId,
  purchases,
  includedRequest,
}: {
  subscriptionPlan: string | null | undefined;
  subscriptionStatus: string | null | undefined;
  subscriptionFrequency: string | null | undefined;
  subscriptionId?: string | null;
  purchases: DomainPurchaseRow[];
  includedRequest?: string | null;
}): DomainOffer {
  // Something already paid for always wins over offering to charge again.
  const waiting = purchases.find((p) => p.status === "awaiting_details");
  if (waiting) return { state: "awaiting_name", purchaseId: waiting.id };

  const open = purchases.find((p) => p.status === "paid" || p.status === "in_progress");
  if (open) {
    const domain = open.details?.domain;
    return { state: "requested", domain: typeof domain === "string" ? domain : null };
  }

  const slug = normalizePlanSlug(subscriptionPlan);
  const ended = ["canceled", "cancelled", "incomplete_expired"].includes(subscriptionStatus || "");
  // Free and one-off plans have no subscription to add a domain to.
  if (!slug || slug === "launch-store" || slug === "starter-site" || ended) {
    return { state: "needs_plan" };
  }

  // A live subscription with no recorded period could be yearly, so the team checks before anyone pays.
  const unknownPeriod = !subscriptionFrequency && Boolean(subscriptionId);
  if (subscriptionFrequency === "yearly" || unknownPeriod) {
    if (includedRequest) return { state: "requested", domain: includedRequest };
    return { state: unknownPeriod ? "check_plan" : "included" };
  }

  return { state: "buy" };
}

export function parsePurchasableDomain(raw: unknown): { domain: string } | { error: string } {
  const domain = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");

  const ending = DOMAIN_ENDINGS.find((e) => domain.endsWith(`.${e}`));
  const name = ending ? domain.slice(0, -(ending.length + 1)) : "";

  if (ending && /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) return { domain };
  return { error: "Enter a name ending in .com, .co.uk or .uk, for example yourbrand.co.uk." };
}
