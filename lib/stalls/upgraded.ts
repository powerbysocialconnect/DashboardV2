import { STALL_THEME_CODES } from "@/lib/billing/plans";
import { isStallStore, readStallUpgrade, type StallStoreLike } from "./plans";

/**
 * The plan rules a design is read with. On a store that was a stall, a stall theme keeps the rules of
 * the stall plan it had, so it looks the same and can be edited as before. Everything else is unchanged.
 */
export function stallRulesFor<T extends StallStoreLike & { stall_upgrade?: unknown }>(
  store: T,
  themeCode: string | null | undefined
): T {
  const upgraded = readStallUpgrade(store);
  if (!upgraded || !STALL_THEME_CODES.has((themeCode ?? "").toLowerCase().trim())) return store;
  return { ...store, lane: "stall", current_plan_name: upgraded.plan };
}

/**
 * For the few stall screens a store that was a stall still needs (its stall orders, chats and sales):
 * the store as the stall it was. Null for a store that never was a stall.
 */
export function stallScreensStore<T extends StallStoreLike & { stall_upgrade?: unknown }>(
  store: T | null | undefined
): T | null {
  if (!store) return null;
  if (isStallStore(store)) return store;
  const upgraded = readStallUpgrade(store);
  return upgraded ? { ...store, lane: "stall", current_plan_name: upgraded.plan } : null;
}

/**
 * The store as the stall screens read it for this person. A co-owner of a store that was a stall keeps
 * working through the stall screens, under the old stall plan's rules. The owner uses the store screens.
 */
export function stallSiteFor<T extends StallStoreLike & { stall_upgrade?: unknown }>(
  store: T | null | undefined,
  memberRole: string
): T | null {
  if (!store) return null;
  if (isStallStore(store)) return store;
  return memberRole === "co_owner" ? stallScreensStore(store) : null;
}

/** A stall, or a store that was one. Buyer reports and the stall admin tools cover both, and no other store. */
export function isStallOrWasStall(store: (StallStoreLike & { stall_upgrade?: unknown }) | null | undefined): boolean {
  return Boolean(store) && (store!.lane === "stall" || readStallUpgrade(store) !== null);
}
