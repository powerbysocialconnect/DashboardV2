/**
 * Which of the owner's sites a vision form is for. One rule for the admin page
 * and the build, so the admin sees the same site that gets built.
 * Plain logic (no Next or Supabase imports) so it can be unit tested.
 */

import { isRecognizedPlanName } from "@/lib/billing/plans";
import { isSiteModeStore, isSitePlanName } from "@/lib/themes/siteMode";

export type VisionSite = {
  id: string;
  subdomain: string | null;
  public_status?: string | null;
  current_plan_name?: string | null;
  branding?: Record<string, unknown> | null;
};

export type VisionTarget<S extends VisionSite> =
  | { kind: "site"; site: S }
  /** Several sites and nothing says which one: an admin has to pick. */
  | { kind: "choose" }
  /** The owner has no site yet: the build creates one. */
  | { kind: "new" }
  /** The only candidate is in the trash: restore it first. */
  | { kind: "trashed"; site: S };

const isTrashed = (site: VisionSite) => site.public_status === "trashed";

/**
 * `sites` must be the form owner's own sites. The order: the site saved on the
 * form, the site at the form's address, the owner's only open site.
 * Never "the newest one".
 */
export function resolveVisionTarget<S extends VisionSite>(
  form: { store_id?: string | null; subdomain: string | null },
  sites: S[]
): VisionTarget<S> {
  const address = form.subdomain?.trim().toLowerCase();
  const named =
    (form.store_id && sites.find((s) => s.id === form.store_id)) ||
    (address && sites.find((s) => s.subdomain?.toLowerCase() === address)) ||
    null;
  if (named) return isTrashed(named) ? { kind: "trashed", site: named } : { kind: "site", site: named };

  const open = sites.filter((s) => !isTrashed(s));
  if (open.length === 1) return { kind: "site", site: open[0] };
  if (open.length > 1) return { kind: "choose" };
  return sites.length ? { kind: "trashed", site: sites[0] } : { kind: "new" };
}

/**
 * Why this form must not be built on this site, or null when it may. A website plan never
 * replaces a store, and a store plan never replaces a website. An older form without a known
 * plan says nothing about the kind of site, so it is not stopped here.
 */
export function visionPlanMismatch(
  form: { plan_name?: string | null },
  site: VisionSite | null,
  ownSites: VisionSite[]
): string | null {
  if (!site || !isRecognizedPlanName(form.plan_name)) return null;
  const wantsWebsite = isSitePlanName(form.plan_name);
  if (wantsWebsite === isSiteModeStore(site)) return null;
  const kind = wantsWebsite ? "website" : "store";
  const canChoose = ownSites.some((s) => !isTrashed(s) && isSiteModeStore(s) === wantsWebsite);
  return canChoose
    ? `This is a ${kind} plan, choose a ${kind}.`
    : `This is a ${kind} plan, but this owner has no ${kind}.`;
}

/** A build that cannot go ahead until the admin does something. `status` is the HTTP status. */
export class VisionTargetError extends Error {
  readonly status: 403 | 409;
  constructor(message: string, status: 403 | 409) {
    super(message);
    this.name = "VisionTargetError";
    this.status = status;
  }
}

/** The site to build on, or null to create one. `storeId` is the site the admin confirmed. */
export function requireBuildSite<S extends VisionSite>(
  form: { store_id?: string | null; subdomain: string | null; plan_name?: string | null },
  ownSites: S[],
  storeId?: string | null
): S | null {
  if (storeId && !ownSites.some((s) => s.id === storeId)) {
    throw new VisionTargetError("That site does not belong to the owner of this vision form.", 403);
  }
  const target = resolveVisionTarget(storeId ? { store_id: storeId, subdomain: null } : form, ownSites);
  if (target.kind === "choose") {
    throw new VisionTargetError("This owner has more than one site. Choose which one this form is for.", 409);
  }
  if (target.kind === "trashed") {
    throw new VisionTargetError("That site is in the trash. Restore it before you build on it.", 409);
  }
  const site = target.kind === "site" ? target.site : null;
  const mismatch = visionPlanMismatch(form, site, ownSites);
  if (mismatch) throw new VisionTargetError(mismatch, 409);
  return site;
}
