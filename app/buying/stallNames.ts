import type { SupabaseClient } from "@supabase/supabase-js";
import { canStoreAcceptCheckout, getEffectiveState, isStorePubliclyAccessible } from "@/lib/stores/storeState";
import { resolveStoreContactPath, type StorePageContactRow } from "@/lib/storefront/contactPath";

export interface StallSummary {
  name: string;
  subdomain: string;
  custom_domain: string | null;
  /** The shop front can be opened. False when it is closed, paused, locked or in the trash. */
  open: boolean;
  /** Something can be bought there right now. */
  selling: boolean;
  /** Relative path to the store's published contact page or enabled homepage contact section, if any. */
  contactPath: string | null;
  /** A stall that has since moved to a store plan. */
  upgraded: boolean;
}

export async function stallNames(admin: SupabaseClient, ids: string[]) {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map<string, StallSummary>();
  const [storesRes, pagesRes, configsRes] = await Promise.all([
    admin
      .from("stores")
      .select(
        "id, name, subdomain, custom_domain, public_status, billing_status, is_disabled, grace_ends_at, access_mode, current_plan_name, trial_ends_at, created_at, stall_closed_at, stall_paused, stall_upgrade"
      )
      .in("id", wanted),
    admin
      .from("store_pages")
      .select("store_id, title, slug, is_published, content_json")
      .in("store_id", wanted)
      .eq("is_published", true),
    admin
      .from("store_theme_configs")
      .select("store_id, homepage_layout")
      .in("store_id", wanted),
  ]);
  if (storesRes.error) throw storesRes.error;
  if (pagesRes.error) throw pagesRes.error;
  if (configsRes.error) throw configsRes.error;

  const pagesByStore = new Map<string, StorePageContactRow[]>();
  for (const row of (pagesRes.data ?? []) as Array<StorePageContactRow & { store_id: string }>) {
    const list = pagesByStore.get(row.store_id) ?? [];
    list.push(row);
    pagesByStore.set(row.store_id, list);
  }
  const layoutByStore = new Map<string, unknown>();
  for (const row of (configsRes.data ?? []) as Array<{ store_id: string; homepage_layout: unknown }>) {
    layoutByStore.set(row.store_id, row.homepage_layout);
  }

  return new Map(
    (storesRes.data ?? []).map((s) => [
      s.id as string,
      {
        name: s.name as string,
        subdomain: s.subdomain as string,
        custom_domain: (s.custom_domain as string | null) ?? null,
        upgraded: Boolean(s.stall_upgrade),
        open: isStorePubliclyAccessible(getEffectiveState(s)),
        selling: canStoreAcceptCheckout(s).allowed,
        contactPath: resolveStoreContactPath(pagesByStore.get(s.id as string), layoutByStore.get(s.id as string)),
      },
    ])
  );
}
