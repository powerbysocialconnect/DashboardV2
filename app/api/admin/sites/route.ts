import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin/auth";
import { findStores } from "@/lib/admin/findStore";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { filterStoresByType, parseSiteTypeFilter, selectAdminSiteRows } from "@/lib/admin/sitesList";

const PAGE_SIZE = 15;

type StoreDetail = {
  id: string;
  name: string;
  subdomain: string;
  status: string;
  access_mode: string | null;
  public_status: string | null;
  is_disabled: boolean | null;
  billing_status: string | null;
  grace_ends_at: string | null;
  created_at: string;
  owner_id: string | null;
  current_plan_name: string | null;
};
type DomainRow = { store_id: string; domain: string; verification_status: string; ssl_status: string };
type OwnerRow = { id: string; email: string | null; full_name: string | null };

/**
 * Admin list of client stores and websites, with a Type (Store / Website) worked
 * out from each store's plan. Database only: no Vercel calls here. Custom hosted
 * sites come from /api/admin/websites on the page.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    await requireAdmin(supabase);
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const params = request.nextUrl.searchParams;
    const type = parseSiteTypeFilter(params.get("type"));
    const status = params.get("status") || "all";
    const q = (params.get("q") || "").trim();
    const pageNum = Math.max(0, Number.parseInt(params.get("page") || "0", 10) || 0);
    const admin = createAdminClient();

    if (type === "custom") {
      return NextResponse.json({ rows: [], total: 0, pageSize: PAGE_SIZE, matchedOnlyStalls: false });
    }

    let matchedIds: string[] | null = null;
    if (q) {
      const found = await findStores(admin, q, { limit: 50 });
      matchedIds = (found || []).map((s: { id: string }) => s.id);
      if (matchedIds.length === 0) {
        return NextResponse.json({ rows: [], total: 0, pageSize: PAGE_SIZE, matchedOnlyStalls: false });
      }
    }

    // Light pass over every store: select lane + plan + branding.kind so stalls are excluded
    // from every filter, count and page.
    let light = admin
      .from("stores")
      .select("id, lane, current_plan_name, created_at, branding_kind:branding->>kind")
      .order("created_at", { ascending: false });
    if (status !== "all") light = light.eq("status", status);
    if (matchedIds) light = light.in("id", matchedIds);
    const { data: lightRows, error: lightError } = await light;
    if (lightError) throw lightError;

    const { pageRows, total, matchedOnlyStalls } = selectAdminSiteRows({
      rows: ((lightRows || []) as unknown as {
        id: string;
        lane: string | null;
        current_plan_name: string | null;
        branding_kind: string | null;
      }[]),
      type,
      query: q,
      page: pageNum,
      pageSize: PAGE_SIZE,
    });
    const ids = pageRows.map((r) => r.id);
    if (ids.length === 0) {
      return NextResponse.json({ rows: [], total, pageSize: PAGE_SIZE, matchedOnlyStalls });
    }

    const [{ data: detailData }, { data: domainData }] = await Promise.all([
      admin
        .from("stores")
        .select(
          "id, name, subdomain, status, access_mode, public_status, is_disabled, billing_status, grace_ends_at, created_at, owner_id, current_plan_name"
        )
        .in("id", ids),
      admin
        .from("store_domains")
        .select("store_id, domain, is_primary, verification_status, ssl_status")
        .in("store_id", ids)
        .neq("verification_status", "removed")
        .order("is_primary", { ascending: false }),
    ]);

    const details = (detailData || []) as unknown as StoreDetail[];
    const domainRows = (domainData || []) as unknown as DomainRow[];
    const ownerIds = Array.from(new Set(details.map((d) => d.owner_id).filter(Boolean))) as string[];
    const { data: ownerData } = ownerIds.length
      ? await admin.from("profiles").select("id, email, full_name").in("id", ownerIds)
      : { data: [] };
    const owners = (ownerData || []) as unknown as OwnerRow[];

    const ownerMap = new Map((owners || []).map((o) => [o.id, o]));
    const detailMap = new Map((details || []).map((d) => [d.id, d]));
    const domainMap = new Map<string, { domain: string; verification_status: string; ssl_status: string }>();
    for (const d of domainRows || []) {
      if (!domainMap.has(d.store_id)) {
        domainMap.set(d.store_id, { domain: d.domain, verification_status: d.verification_status, ssl_status: d.ssl_status });
      }
    }

    const rows = pageRows
      .map((r) => {
        const d = detailMap.get(r.id);
        if (!d) return null;
        const owner = d.owner_id ? ownerMap.get(d.owner_id) : null;
        return {
          id: d.id,
          type: r.type,
          name: d.name,
          subdomain: d.subdomain,
          status: d.status,
          access_mode: d.access_mode ?? null,
          public_status: d.public_status ?? null,
          is_disabled: d.is_disabled ?? false,
          billing_status: d.billing_status ?? null,
          grace_ends_at: d.grace_ends_at ?? null,
          created_at: d.created_at,
          planName: resolveStorePlan(d).plan?.displayName ?? null,
          owner: owner ? { email: owner.email, full_name: owner.full_name } : null,
          domainStatus: domainMap.get(d.id) ?? null,
        };
      })
      .filter(Boolean);

    return NextResponse.json({ rows, total, pageSize: PAGE_SIZE });
  } catch (err: unknown) {
    console.error("[admin/sites] list failed", err);
    return NextResponse.json({ error: "Could not load sites." }, { status: 500 });
  }
}
