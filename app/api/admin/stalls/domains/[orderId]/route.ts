import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { isUuid } from "@/lib/products/handle";
import { adminDomainAction, DomainPurchaseError } from "@/lib/stalls/domainPurchase";
import { realPurchaseDeps } from "@/lib/stalls/domainDeps";
import { parseAdminAction, adminScreenStatus } from "@/lib/stalls/domainAdminShape";
import { purchaseFail } from "@/lib/stalls/domainPurchaseRoute";
import { DomainServiceError } from "@/lib/domains/service";

const MESSAGES: Record<string, string> = {
  mark_purchased: "Marked as purchased. Now connect it to the stall.",
  connect: "Connected to the stall. It goes live when the domain address works.",
  check: "Checked.",
  cannot_register: "Refunded in full and the owner is told.",
};

/** POST { action, reason?, expiresAt? }: one step of the manual domain flow. */
export async function POST(req: NextRequest, props: { params: Promise<{ orderId: string }> }) {
  try {
    const { user } = await requireAdminUser();
    const { orderId } = await props.params;
    if (!isUuid(orderId)) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    const body = (await req.json().catch(() => null)) as { action?: unknown; reason?: unknown; expiresAt?: unknown } | null;
    const action = parseAdminAction(body?.action);
    if (!action) return NextResponse.json({ error: "Unknown action.", code: "INVALID_ACTION" }, { status: 400 });
    const admin = createAdminClient();
    const order = await adminDomainAction(admin, orderId, action, await realPurchaseDeps(admin, user.id), {
      note: typeof body?.reason === "string" ? body.reason : null,
      expiresAt: typeof body?.expiresAt === "string" ? body.expiresAt : null,
    });
    const stillWaiting = body?.action === "mark_active" && order.status !== "active";
    return NextResponse.json({
      order: { id: order.id, status: adminScreenStatus(order.status), refunded: order.status === "failed_refunded", admin_note: order.admin_note, updated_at: order.updated_at },
      message: stillWaiting ? "The domain address is not working yet. Check again in a few minutes." : MESSAGES[action],
    });
  } catch (err) {
    if (err instanceof DomainPurchaseError) return purchaseFail(err);
    if (err instanceof DomainServiceError) return domainErrorResponse(err);
    return purchaseFail(err);
  }
}
