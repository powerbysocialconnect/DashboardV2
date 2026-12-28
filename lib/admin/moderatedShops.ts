import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveStallDomain, stallPublicUrl, type StallDomainRecord } from "@/lib/admin/stallsList";
import { shopKind, type ShopKind } from "@/lib/stalls/shopKind";
import { storesWithHeldMoney } from "@/lib/stalls/heldMoney";
import { canStoreAcceptCheckout, getEffectiveState } from "@/lib/stores/storeState";

/** What the admin Reports list knows about a shop: a stall, a store or a website. */
export interface ModeratedShop {
  store_id: string;
  name: string;
  kind: ShopKind;
  public_url: string | null;
  paused: boolean;
  closed: boolean;
  payouts_frozen: boolean;
  can_freeze: boolean;
  auto_flagged: boolean;
  auto_flag_reason: string | null;
  /** Why it is offline apart from our hold; reopening leaves this in place. */
  also_offline: string | null;
}

const COLUMNS =
  "id, name, subdomain, lane, current_plan_name, branding, stall_upgrade, stall_paused, stall_closed_at, payouts_frozen, auto_flagged, auto_flag_reason, public_status, billing_status, is_disabled, access_mode, trial_ends_at, created_at";

type Row = {
  id: string;
  name: string;
  subdomain: string | null;
  lane: string | null;
  current_plan_name: string | null;
  branding: Record<string, unknown> | null;
  stall_upgrade: unknown;
  stall_paused: boolean | null;
  stall_closed_at: string | null;
  payouts_frozen: boolean | null;
  auto_flagged: boolean | null;
  auto_flag_reason: string | null;
  public_status: string | null;
  billing_status: string | null;
  is_disabled: boolean | null;
  access_mode: string | null;
  trial_ends_at: string | null;
  created_at: string | null;
};

type StateRow = Parameters<typeof getEffectiveState>[0];

/** What buyers get from a shop that was a stall, in the admin list's words. */
export function buyerStatus(row: StateRow): string {
  if (row.stall_closed_at) return "Closed";
  if (row.stall_paused) return "Paused";
  const offline = alsoOffline(row);
  if (offline) return offline === "Paused outside this list" ? "Paused" : offline;
  const checkout = canStoreAcceptCheckout(row);
  if (checkout.allowed || checkout.state === "password_locked") return "Open";
  return checkout.state === "suspended_unpaid" ? "Billing suspended" : "Checkout paused";
}

function alsoOffline(row: StateRow): string | null {
  const state = getEffectiveState({ ...row, stall_paused: false, stall_closed_at: null });
  if (state === "suspended_unpaid") return "Billing suspended";
  if (state === "trashed") return "In the owner's trash";
  if (state === "disabled") return "Disabled";
  if (state === "paused_full") return "Paused outside this list";
  return null;
}

/**
 * The shops behind the given reports and log rows, and the queue of every shop that is flagged, paused,
 * closed or frozen (a flag from low ratings has no report of its own).
 */
export async function loadModeratedShops(
  admin: SupabaseClient,
  storeIds: string[]
): Promise<{ shops: Map<string, ModeratedShop>; queue: ModeratedShop[] }> {
  const ids = Array.from(new Set(storeIds));
  const [listed, held] = await Promise.all([
    ids.length > 0 ? admin.from("stores").select(COLUMNS).in("id", ids) : Promise.resolve({ data: [], error: null }),
    admin
      .from("stores")
      .select(COLUMNS)
      .or("auto_flagged.eq.true,stall_paused.eq.true,stall_closed_at.not.is.null,payouts_frozen.eq.true")
      .limit(200),
  ]);
  const failed = listed.error || held.error;
  if (failed) throw new Error(`Could not load reported shops: ${failed.message}`);

  const rows = new Map<string, Row>();
  for (const row of [...((listed.data ?? []) as Row[]), ...((held.data ?? []) as Row[])]) rows.set(row.id, row);
  const allIds = Array.from(rows.keys());

  const [withMoney, { data: domainRows }] = await Promise.all([
    storesWithHeldMoney(admin, allIds),
    allIds.length > 0
      ? admin
          .from("store_domains")
          .select("store_id, domain, is_primary, verification_status, ssl_status")
          .in("store_id", allIds)
          .neq("verification_status", "removed")
          .order("is_primary", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  const domains = new Map<string, StallDomainRecord[]>();
  for (const row of (domainRows ?? []) as (StallDomainRecord & { store_id: string })[]) {
    domains.set(row.store_id, [...(domains.get(row.store_id) ?? []), row]);
  }

  const shops = new Map<string, ModeratedShop>();
  for (const row of rows.values()) {
    const kind = shopKind(row);
    const domain = resolveStallDomain(domains.get(row.id));
    shops.set(row.id, {
      store_id: row.id,
      name: row.name,
      kind,
      public_url: stallPublicUrl({
        subdomain: row.subdomain,
        customDomain: domain.customDomain,
        customDomainWorking: domain.working,
      }),
      paused: row.stall_paused === true,
      closed: Boolean(row.stall_closed_at),
      payouts_frozen: row.payouts_frozen === true,
      can_freeze: kind === "stall" || withMoney.has(row.id),
      auto_flagged: row.auto_flagged === true,
      auto_flag_reason: row.auto_flag_reason,
      also_offline: alsoOffline(row),
    });
  }

  const queue = Array.from(shops.values()).filter(
    (shop) => shop.auto_flagged || shop.paused || shop.closed || shop.payouts_frozen
  );
  return { shops, queue };
}
