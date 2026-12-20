import { NextRequest, NextResponse } from "next/server";
import { openDomainStore } from "@/lib/stalls/domainRoute";
import { DomainPurchaseError, searchDomains, searchRateOk } from "@/lib/stalls/domainPurchase";
import { autoRegistrar } from "@/lib/stalls/domainRegistrar";
import { purchaseFail } from "@/lib/stalls/domainPurchaseRoute";

/** GET ?q=mybrand or mybrand.com: prices and availability. Plan-gated by lane. */
export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    const opened = await openDomainStore(id, { requireAllowed: true });
    if ("error" in opened) return opened.error;
    if (!searchRateOk(opened.store.id)) {
      throw new DomainPurchaseError("You are searching very fast. Wait a minute and try again.", 429, "RATE_LIMITED");
    }
    const q = req.nextUrl.searchParams.get("q") ?? "";
    const out = await searchDomains(opened.access.admin, { registrar: await autoRegistrar() }, q, opened.lane);
    return NextResponse.json(out);
  } catch (err) {
    return purchaseFail(err);
  }
}
