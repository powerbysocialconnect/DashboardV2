import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { getAdminEditTarget } from "@/lib/admin/editStoreServer";
import { isStoreId } from "@/lib/admin/editStore";
import { ACTIVE_SITE_COOKIE, decideSwitchSite, listDashboardSites } from "@/lib/dashboard/ownerSites";
import {
  activeSiteCookieOptions,
  loadOwnerSites,
  rememberLastSite,
  resolveOwnerSite,
} from "@/lib/dashboard/ownerSitesServer";

async function currentUserId(): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/**
 * Which store the dashboard should load. "admin" only for a signed-in admin
 * with a valid "Edit this store" session; everyone else gets "owner" with their
 * own active site and the list they can switch between.
 */
export async function GET() {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ mode: "owner" }, { status: 401 });

  try {
    const admin = createAdminClient();
    const target = await getAdminEditTarget(userId, admin);
    if (target) {
      return NextResponse.json({
        mode: "admin",
        storeId: target.id,
        storeName: target.name,
        subdomain: target.subdomain,
      });
    }
    const { site, sites, role } = await resolveOwnerSite(userId, admin);
    if (!site) return NextResponse.json({ mode: "owner" });
    return NextResponse.json({
      mode: "owner",
      storeId: site.id,
      ...(role ? { role } : {}),
      sites: listDashboardSites(sites),
    });
  } catch {
    return NextResponse.json({ error: "Could not check which store to open." }, { status: 503 });
  }
}

/** Switch to another of the signed-in owner's sites. Body: { storeId }. */
export async function POST(request: NextRequest) {
  const userId = await currentUserId();
  const body = await request.json().catch(() => null);
  const storeId = body?.storeId;

  try {
    const admin = createAdminClient();
    const mayLookUp = Boolean(userId) && isStoreId(storeId);
    const [target, ownSites] = mayLookUp
      ? await Promise.all([getAdminEditTarget(userId!, admin), loadOwnerSites(userId!, admin)])
      : [null, []];
    const decision = decideSwitchSite({ userId, storeId, ownSites, adminEditing: Boolean(target) });
    if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: decision.status });

    (await cookies()).set(ACTIVE_SITE_COOKIE, decision.storeId, activeSiteCookieOptions());
    await rememberLastSite(userId!, decision.storeId, admin);
    return NextResponse.json({ ok: true, storeId: decision.storeId });
  } catch {
    return NextResponse.json({ error: "Could not switch. Try again." }, { status: 503 });
  }
}
