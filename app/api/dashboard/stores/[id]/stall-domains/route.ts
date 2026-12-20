import { NextRequest, NextResponse } from "next/server";
import { connectDomain, listStoreDomains } from "@/lib/domains/service";
import { domainFail, openDomainStall, openDomainStore } from "@/lib/stalls/domainRoute";
import { domainPurchaseOn } from "@/lib/stalls/domains";
import { listDomainOrderViews } from "@/lib/stalls/domainPurchase";

/** Lane (stall, store or website), plan state and the domains. Basic gets the locked state (no domains are shown as editable). */
export async function GET(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    const opened = await openDomainStore(id, { requireAllowed: false });
    if ("error" in opened) return opened.error;
    const { gate, store, lane } = opened;
    const domains = await listStoreDomains(store.id);
    return NextResponse.json({
      lane,
      allowed: gate.allowed,
      ...(gate.allowed ? { tier: gate.tier } : { code: gate.code, message: gate.message, upgradeUrl: gate.upgradeUrl }),
      gifted: store.plan_source === "admin_gift",
      defaultAddress: `${store.subdomain}.pixeocommerce.com`,
      domains,
      purchaseAvailable: domainPurchaseOn(),
      orders: gate.allowed ? await listDomainOrderViews(opened.access.admin, store.id) : [],
    });
  } catch (err) {
    return domainFail(err);
  }
}

/** Connect your own domain: Plus and Pro only, checked here on the server. */
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    const opened = await openDomainStall(id, { requireAllowed: true });
    if ("error" in opened) return opened.error;
    const body = await request.json().catch(() => ({}));
    const domain = typeof body?.domain === "string" ? body.domain : "";
    const domains = await connectDomain(opened.store.id, domain, opened.access.user.id, "self");
    return NextResponse.json({ domains }, { status: 201 });
  } catch (err) {
    return domainFail(err);
  }
}
