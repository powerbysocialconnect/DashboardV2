import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { countCompletedStallSalesByStore } from "@/lib/stalls/money";
import { canReleaseEarlyOnBuyerConfirm, normalizeEarlyPayoutPolicy } from "@/lib/stalls/shipping";
import {
  daysLeftOnSetupRequest,
  findActiveStallSetupRequest,
  isActiveStallSetupRequest,
  isFounderForStallOverride,
  type StallSetupRequestRow,
} from "@/lib/stalls/setupService";
import {
  matchesAdminStallSearch,
  resolveStallDomain,
  stallPublicUrl,
  type StallDomainRecord,
} from "@/lib/admin/stallsList";
import { readStallUpgrade } from "@/lib/stalls/plans";
import { buyerStatus, loadModeratedShops } from "@/lib/admin/moderatedShops";

/**
 * GET /api/admin/stalls?search=&filter=all|open|closed|gifted|reported|flagged
 * Lists all Stalls with report counts and moderation flags, plus the reports, the flagged or held shops
 * and the audit log for stalls and stores alike.
 */
export async function GET(request: NextRequest) {
  try {
    const { user: adminUser } = await requireAdminUser();
    const admin = createAdminClient();

    const search = request.nextUrl.searchParams.get("search")?.trim().toLowerCase() || "";
    const filter = request.nextUrl.searchParams.get("filter")?.trim().toLowerCase() || "all";

    const [{ data: rawStalls, error: stallsError }, { data: rawReports }, { data: rawAudit }] =
      await Promise.all([
        admin
          .from("stores")
          .select(
            "id, lane, branding, stall_upgrade, name, subdomain, owner_id, seller_type, trader_kind, current_plan_name, plan_source, gifted_until, gifted_by, gift_note, unlimited_items, unlimited_items_by, unlimited_items_at, buyer_protection_enabled, buyer_protection_by, buyer_protection_at, early_payout_policy, stall_open, stall_paused, stall_closed_reason, stall_closed_at, payouts_frozen, auto_flagged, auto_flag_reason, auto_flagged_at, created_at, public_status, billing_status, grace_ends_at, is_disabled, access_mode, trial_ends_at"
          )
          // Stalls, and the stores that were stalls: their reports and tools stay here.
          .or("lane.eq.stall,stall_upgrade.not.is.null")
          .order("created_at", { ascending: false })
          .limit(200),
        admin
          .from("stall_reports")
          .select(
            "id, store_id, product_id, order_id, order_number, reporter_role, reporter_email, reason, details, photo_url, photo_urls, status, admin_action, admin_note, resolved_at, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(200),
        admin
          .from("stall_admin_audit_log")
          .select("id, store_id, admin_id, action, old_plan, new_plan, gifted_until, note, reason, created_at")
          .order("created_at", { ascending: false })
          .limit(60),
      ]);

    if (stallsError) {
      console.error("[admin/stalls GET]", stallsError);
      return NextResponse.json({ error: "Could not load stalls." }, { status: 500 });
    }

    type StallRow = {
      id: string;
      lane: string | null;
      branding: Record<string, unknown> | null;
      stall_upgrade: unknown;
      name: string;
      subdomain: string | null;
      owner_id: string;
      seller_type: string | null;
      trader_kind: string | null;
      current_plan_name: string | null;
      plan_source: string | null;
      gifted_until: string | null;
      gifted_by: string | null;
      gift_note: string | null;
      unlimited_items: boolean | null;
      unlimited_items_by: string | null;
      unlimited_items_at: string | null;
      buyer_protection_enabled: boolean | null;
      buyer_protection_by: string | null;
      buyer_protection_at: string | null;
      early_payout_policy: string | null;
      stall_open: boolean;
      stall_paused: boolean;
      stall_closed_reason: string | null;
      stall_closed_at: string | null;
      payouts_frozen: boolean;
      auto_flagged: boolean;
      auto_flag_reason: string | null;
      auto_flagged_at: string | null;
      created_at: string;
    };
    type ReportRow = {
      id: string;
      store_id: string;
      product_id: string | null;
      order_id: string | null;
      order_number: string | null;
      reporter_role: string;
      reporter_email: string | null;
      reason: string;
      details: string | null;
      photo_url: string | null;
      photo_urls?: unknown;
      status: string;
      admin_action: string | null;
      admin_note: string | null;
      resolved_at: string | null;
      created_at: string;
    };
    type AuditRow = {
      id: string;
      store_id: string;
      admin_id: string | null;
      action: string;
      old_plan: string | null;
      new_plan: string | null;
      gifted_until: string | null;
      note: string | null;
      reason: string | null;
      created_at: string;
    };
    type ProfileRow = { id: string; email: string | null; full_name: string | null };
    type ProductTitleRow = { id: string; name: string | null };
    type StoreProductRow = { id: string; store_id: string; active: boolean | null };
    type StoreDomainRow = StallDomainRecord & { store_id: string };

    const stallsList = (rawStalls ?? []) as StallRow[];
    const reportsList = (rawReports ?? []) as ReportRow[];
    const auditList = (rawAudit ?? []) as AuditRow[];

    const ownerIds = Array.from(new Set(stallsList.map((s) => s.owner_id).filter(Boolean)));
    const adminIds = Array.from(
      new Set(auditList.map((a) => a.admin_id).filter((id): id is string => Boolean(id)))
    );
    const setterIds = stallsList
      .flatMap((s) => [s.unlimited_items_by, s.buyer_protection_by])
      .filter((id): id is string => Boolean(id));
    const profileIds = Array.from(new Set([...ownerIds, ...adminIds, ...setterIds]));
    const productIds = Array.from(
      new Set(reportsList.map((r) => r.product_id).filter((id): id is string => Boolean(id)))
    );
    const storeIds = stallsList.map((s) => s.id);

    const [{ data: profiles }, { data: products }, { data: storeProducts }, { data: setupRows }, { data: domainRows }, completedSalesByStore] = await Promise.all([
      profileIds.length > 0
        ? admin.from("profiles").select("id, email, full_name").in("id", profileIds)
        : Promise.resolve({ data: [] as ProfileRow[] }),
      productIds.length > 0
        ? admin.from("products").select("id, name").in("id", productIds)
        : Promise.resolve({ data: [] as ProductTitleRow[] }),
      storeIds.length > 0
        ? admin.from("products").select("id, store_id, active").in("store_id", storeIds)
        : Promise.resolve({ data: [] as StoreProductRow[] }),
      storeIds.length > 0
        ? admin
            .from("stall_setup_requests")
            .select("id, store_id, owner_id, status, package, items_added_by_admin, notes, paid_at, access_until, completed_at, closed_at, is_founder_override, override_reason, created_at")
            .in("store_id", storeIds)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] as StallSetupRequestRow[] }),
      storeIds.length > 0
        ? admin
            .from("store_domains")
            .select("store_id, domain, is_primary, verification_status, ssl_status")
            .in("store_id", storeIds)
            .neq("verification_status", "removed")
            .order("is_primary", { ascending: false })
        : Promise.resolve({ data: [] as StoreDomainRow[] }),
      countCompletedStallSalesByStore(admin, storeIds),
    ]);

    const domainsByStore = new Map<string, StoreDomainRow[]>();
    for (const row of (domainRows ?? []) as StoreDomainRow[]) {
      const list = domainsByStore.get(row.store_id) ?? [];
      list.push(row);
      domainsByStore.set(row.store_id, list);
    }

    const setupByStore = new Map<string, StallSetupRequestRow[]>();
    for (const row of (setupRows ?? []) as StallSetupRequestRow[]) {
      const list = setupByStore.get(row.store_id) ?? [];
      list.push(row);
      setupByStore.set(row.store_id, list);
    }
    const now = new Date();

    const profileMap = new Map(((profiles ?? []) as ProfileRow[]).map((p) => [p.id, p]));
    const productMap = new Map(((products ?? []) as ProductTitleRow[]).map((p) => [p.id, p.name]));
    const storeMap = new Map(stallsList.map((s) => [s.id, s]));

    const itemCountByStore = new Map<string, number>();
    for (const p of (storeProducts ?? []) as StoreProductRow[]) {
      if (p.active !== false) {
        itemCountByStore.set(p.store_id, (itemCountByStore.get(p.store_id) ?? 0) + 1);
      }
    }

    const openReportsByStore = new Map<string, number>();
    const totalReportsByStore = new Map<string, number>();
    for (const r of reportsList) {
      totalReportsByStore.set(r.store_id, (totalReportsByStore.get(r.store_id) ?? 0) + 1);
      if (r.status === "open") {
        openReportsByStore.set(r.store_id, (openReportsByStore.get(r.store_id) ?? 0) + 1);
      }
    }

    const enrichedStalls = stallsList
      .map((s) => {
        const owner = profileMap.get(s.owner_id);
        const openReportsCount = openReportsByStore.get(s.id) ?? 0;
        const totalReportsCount = totalReportsByStore.get(s.id) ?? 0;
        const storeSetupRows = setupByStore.get(s.id) ?? [];
        const activeSetup = findActiveStallSetupRequest(storeSetupRows, now);
        const latestSetup = activeSetup ?? storeSetupRows[0] ?? null;
        const resolvedDomain = resolveStallDomain(domainsByStore.get(s.id));
        const publicUrl = stallPublicUrl({
          subdomain: s.subdomain,
          customDomain: resolvedDomain.customDomain,
          customDomainWorking: resolvedDomain.working,
        });
        const { lane, branding, stall_upgrade, ...row } = s;
        const upgraded = readStallUpgrade({
          lane,
          current_plan_name: s.current_plan_name,
          branding,
          stall_upgrade,
        }) !== null;
        return {
          ...row,
          upgraded,
          // A store has no stall open/closed switch: what the seller left there closes nothing.
          stall_open: upgraded || row.stall_open !== false,
          status_label: upgraded
            ? buyerStatus(s)
            : row.stall_closed_at ? "Closed" : row.stall_paused ? "Paused" : row.stall_open === false ? "Closed" : "Open",
          custom_domain: resolvedDomain.customDomain,
          custom_domain_working: resolvedDomain.working,
          custom_domain_status: resolvedDomain.verificationStatus,
          custom_domain_ssl: resolvedDomain.sslStatus,
          all_domains: resolvedDomain.allDomains,
          public_url: publicUrl,
          owner_email: owner?.email ?? null,
          owner_name: owner?.full_name ?? null,
          unlimited_items: s.unlimited_items === true,
          unlimited_items_by_email: s.unlimited_items_by ? profileMap.get(s.unlimited_items_by)?.email ?? null : null,
          buyer_protection_enabled: s.buyer_protection_enabled !== false,
          buyer_protection_by_email: s.buyer_protection_by ? profileMap.get(s.buyer_protection_by)?.email ?? null : null,
          early_payout_policy: normalizeEarlyPayoutPolicy(s.early_payout_policy),
          completed_sales_count: completedSalesByStore.get(s.id) ?? 0,
          early_payout_active: canReleaseEarlyOnBuyerConfirm({
            policy: s.early_payout_policy,
            completedSales: completedSalesByStore.get(s.id) ?? 0,
          }),
          items_count: itemCountByStore.get(s.id) ?? 0,
          open_reports_count: openReportsCount,
          total_reports_count: totalReportsCount,
          setup_request: latestSetup && !upgraded
            ? {
                id: latestSetup.id,
                status: latestSetup.status,
                active: isActiveStallSetupRequest(latestSetup, now),
                package: latestSetup.package ?? "items",
                items_added_by_admin: Number(latestSetup.items_added_by_admin ?? 0),
                notes: latestSetup.notes ?? null,
                paid_at: latestSetup.paid_at,
                access_until: latestSetup.access_until,
                days_left: daysLeftOnSetupRequest(latestSetup, now),
                is_founder_override: latestSetup.is_founder_override === true,
                override_reason: latestSetup.override_reason ?? null,
              }
            : null,
        };
      })
      .filter((s) => {
        if (search && !matchesAdminStallSearch(s, search)) return false;
        if (filter === "open") return s.status_label === "Open";
        if (filter === "closed") return s.status_label !== "Open";
        if (filter === "gifted") return s.plan_source === "admin_gift";
        if (filter === "reported") return s.open_reports_count > 0;
        if (filter === "flagged") return s.auto_flagged === true;
        if (filter === "setup_booked") return s.setup_request?.active === true;
        return true;
      });

    // Reports, flags and the audit log cover ordinary stores too, which the stall list leaves out.
    const { shops, queue } = await loadModeratedShops(admin, [
      ...reportsList.map((r) => r.store_id),
      ...auditList.map((a) => a.store_id),
    ]);

    const enrichedReports = reportsList
      .map((r) => {
        const shop = shops.get(r.store_id) ?? null;
        const urls = Array.isArray(r.photo_urls)
          ? r.photo_urls.filter((u): u is string => typeof u === "string" && u.length > 0)
          : [];
        const mergedUrls = urls.length > 0 ? urls : r.photo_url ? [r.photo_url] : [];
        return {
          ...r,
          photo_urls: mergedUrls,
          shop,
          product_title: r.product_id ? productMap.get(r.product_id) ?? "Removed item" : null,
        };
      })
      .sort((a, b) => {
        if (a.status === "open" && b.status !== "open") return -1;
        if (a.status !== "open" && b.status === "open") return 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

    const enrichedAudit = auditList.map((a) => ({
      ...a,
      stall_name: shops.get(a.store_id)?.name ?? "Unknown shop",
      admin_email: a.admin_id ? profileMap.get(a.admin_id)?.email ?? null : "System",
    }));

    const canFounderOverride = isFounderForStallOverride({
      id: adminUser.id,
      email: adminUser.email,
      is_admin: true,
    });

    return NextResponse.json({
      stalls: enrichedStalls,
      reports: enrichedReports,
      queue,
      auditLog: enrichedAudit,
      can_founder_override: canFounderOverride,
    });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
