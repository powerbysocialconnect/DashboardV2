/**
 * Launching a vision form: its site goes live and the form is marked launched.
 * The server applies the same rule as the build (requireBuildSite), so a website form
 * never puts a store live, and one launch never puts an owner's other sites live.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { VisionTargetError, requireBuildSite, type VisionSite } from "@/lib/stores/visionTarget";

const SITE_COLUMNS = "id, owner_id, name, subdomain, status, public_status, current_plan_name, branding";

type LaunchForm = {
  user_id: string | null;
  store_id?: string | null;
  subdomain: string | null;
  plan_name?: string | null;
};

type OwnedSite = VisionSite & { owner_id: string | null; status?: string | null };

/**
 * `storeId` is the site the admin saw on the page. Throws VisionTargetError, before anything is
 * written, when it is not clear or not right which site goes live.
 */
export async function launchVisionForm(
  db: SupabaseClient,
  visionFormId: string,
  storeId?: string | null
): Promise<{ store: { id: string; status: "live"; published_at: string } | null }> {
  const { data: form, error: formError } = await db
    .from("vision_forms")
    .select("id, user_id, store_id, subdomain, plan_name")
    .eq("id", visionFormId)
    .maybeSingle();
  if (formError) throw formError;
  if (!form) throw new VisionTargetError("This vision form no longer exists.", 404);

  let sites: OwnedSite[] = [];
  if (form.user_id) {
    const { data, error } = await db.from("stores").select(SITE_COLUMNS).eq("owner_id", form.user_id);
    if (error) throw error;
    sites = (data ?? []) as OwnedSite[];
  }
  const site = requireBuildSite(form, sites, storeId);

  let store: { id: string; status: "live"; published_at: string } | null = null;
  // The site first: if that fails the form stays as it was and the admin can try again.
  if (site) {
    const live = { status: "live" as const, published_at: new Date().toISOString() };
    const { data: updated, error } = await db
      .from("stores")
      .update(live)
      .eq("id", site.id)
      .eq("owner_id", form.user_id)
      .select("id");
    if (error) throw error;
    if (!updated?.length) throw new VisionTargetError("This site changed owner. Reload the page and try again.", 409);
    store = { id: site.id, ...live };
  }

  const { error } = await db
    .from("vision_forms")
    .update(site ? { status: "launched", store_id: site.id } : { status: "launched" })
    .eq("id", visionFormId);
  if (error) throw error;
  return { store };
}

const cleanAddress = (value: string | null) => (value ?? "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();

/**
 * The repair button: sites that should be live because their form is launched. Each form puts at
 * most its own site live. A form without an owner is matched by address, when only one site fits.
 * Forms that need an admin (no clear site, wrong kind, in the trash) are counted, not guessed.
 */
export function sitesToRepair<S extends OwnedSite>(forms: LaunchForm[], sites: S[]): { ids: string[]; unclear: number } {
  const ids = new Set<string>();
  let unclear = 0;
  for (const form of forms) {
    const address = cleanAddress(form.subdomain);
    const candidates = form.user_id
      ? sites.filter((site) => site.owner_id === form.user_id)
      : sites.filter((site) => address && cleanAddress(site.subdomain) === address);
    try {
      const site = requireBuildSite(form, candidates);
      if (site && site.status !== "live") ids.add(site.id);
    } catch (error) {
      if (!(error instanceof VisionTargetError)) throw error;
      unclear += 1;
    }
  }
  return { ids: [...ids], unclear };
}

export async function repairLaunchedSites(db: SupabaseClient): Promise<{ count: number; unclear: number }> {
  const [forms, sites] = await Promise.all([
    db.from("vision_forms").select("user_id, store_id, subdomain, plan_name").eq("status", "launched"),
    db.from("stores").select(SITE_COLUMNS),
  ]);
  if (forms.error) throw forms.error;
  if (sites.error) throw sites.error;
  const { ids, unclear } = sitesToRepair((forms.data ?? []) as LaunchForm[], (sites.data ?? []) as OwnedSite[]);
  if (ids.length) {
    const { error } = await db
      .from("stores")
      .update({ status: "live", published_at: new Date().toISOString() })
      .in("id", ids);
    if (error) throw error;
  }
  return { count: ids.length, unclear };
}
