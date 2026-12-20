import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { listAdminDomainOrders, runDomainRenewalReminders, type DomainOrderStatus } from "@/lib/stalls/domainPurchase";
import { realPurchaseDeps } from "@/lib/stalls/domainDeps";
import { adminOrderJson } from "@/lib/stalls/domainAdminShape";

const ALL: DomainOrderStatus[] = [
  "domain_upgrade_needed", "registering", "purchased", "connected", "active", "failed_refunded", "refund_failed", "cancelled",
];

/** GET /api/admin/stalls/domains[?status=all]: the domain orders that need an admin (or all paid ones). */
export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAdminUser();
    const all = req.nextUrl.searchParams.get("status") === "all";
    const admin = createAdminClient();
    // No cron: renewal reminders go out when an admin opens the queue. A failure never blocks the list.
    await runDomainRenewalReminders(admin, await realPurchaseDeps(admin, user.id)).catch((e) => console.error("[stall-domain] reminders failed", e instanceof Error ? e.message : "unknown"));
    const orders = await listAdminDomainOrders(admin, { statuses: all ? ALL : undefined });
    return NextResponse.json({ orders: orders.map(adminOrderJson) });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
