import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { listAdminDomainOrders, type DomainOrderStatus } from "@/lib/stalls/domainPurchase";
import { adminOrderJson } from "@/lib/stalls/domainAdminShape";

const ALL: DomainOrderStatus[] = [
  "domain_upgrade_needed", "registering", "purchased", "connected", "active", "failed_refunded", "refund_failed", "cancelled",
];

/** GET /api/admin/stalls/domains[?status=all]: the domain orders that need an admin (or all paid ones). */
export async function GET(req: NextRequest) {
  try {
    await requireAdminUser();
    const all = req.nextUrl.searchParams.get("status") === "all";
    const orders = await listAdminDomainOrders(createAdminClient(), { statuses: all ? ALL : undefined });
    return NextResponse.json({ orders: orders.map(adminOrderJson) });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
