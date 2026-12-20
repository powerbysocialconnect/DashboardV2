import { NextRequest, NextResponse } from "next/server";
import { isUuid } from "@/lib/products/handle";
import { openDomainStall } from "@/lib/stalls/domainRoute";
import { domainOrderView, loadOwnedOrder, resumeDomainOrder } from "@/lib/stalls/domainPurchase";
import { realPurchaseDeps } from "@/lib/stalls/domainDeps";
import { purchaseFail } from "@/lib/stalls/domainPurchaseRoute";

/** The owner's page polls this after paying. It also nudges a connected domain towards "live". */
export async function GET(_req: NextRequest, props: { params: Promise<{ id: string; orderId: string }> }) {
  try {
    const { id, orderId } = await props.params;
    const opened = await openDomainStall(id, { requireAllowed: false });
    if ("error" in opened) return opened.error;
    if (!isUuid(orderId)) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    const admin = opened.access.admin;
    const order = await loadOwnedOrder(admin, opened.store.id, orderId);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    await resumeDomainOrder(admin, order, await realPurchaseDeps(admin, opened.access.user.id));
    const fresh = (await loadOwnedOrder(admin, opened.store.id, orderId)) ?? order;
    return NextResponse.json(await domainOrderView(admin, fresh));
  } catch (err) {
    return purchaseFail(err);
  }
}
