import { getPlan } from "@/lib/billing/plans";
import { isStallOrWasStall } from "@/lib/stalls/upgraded";
import { isSiteModeStore } from "@/lib/themes/siteMode";

/** The word buyers, owners and admins read for a shop. */
export type ShopKind = "stall" | "store" | "website";

type ShopLike = {
  lane?: string | null;
  current_plan_name?: string | null;
  branding?: unknown;
  stall_upgrade?: unknown;
};

export function shopKind(shop: ShopLike): ShopKind {
  if (shop.lane === "stall") return "stall";
  if (isStallOrWasStall(shop as Parameters<typeof isStallOrWasStall>[0])) return "store";
  // Website plans by name ("growth-site", "website-store-blog"), including the two that also sell products.
  return /-site$|^website-/.test(getPlan(shop.current_plan_name).name) ? "website" : "store";
}

/** The kind buyers can report, or null for a website that sells no products. */
export function reportableKind(shop: ShopLike | null | undefined): ShopKind | null {
  if (!shop) return null;
  const kind = shopKind(shop);
  if (kind === "stall" || isStallOrWasStall(shop as Parameters<typeof isStallOrWasStall>[0])) return kind;
  return isSiteModeStore(shop as Parameters<typeof isSiteModeStore>[0]) ? null : kind;
}
