import { NextRequest, NextResponse } from "next/server";
import { openDomainStall } from "@/lib/stalls/domainRoute";

/**
 * STUB: buying a domain through PixeoCommerce (about 15 GBP a year) is not built. It waits for the
 * register-domain review. When it is built it needs, at least:
 *  1. search + price: Vercel domain availability and price (get_domain_availability / get_domain_price),
 *     then our own price in the stall's currency;
 *  2. take payment first: a Stripe checkout (yearly, test mode until launch), with the domain and stall in
 *     the metadata and a webhook that books the domain only after the payment succeeds;
 *  3. register at Vercel (buy_domain) with the buyer's contact details, then connectDomain(..., "admin")
 *     with skipPlanCheckReason so DNS is added to the project and the stall;
 *  4. renewals (yearly), a refund path if registration fails, and a record of who owns the domain;
 *  5. a Plus or Pro check on the server, exactly like the connect route.
 * Until then this answers 501 and the page says it is coming.
 */
export async function POST(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const opened = await openDomainStall(id, { requireAllowed: true });
  if ("error" in opened) return opened.error;
  return NextResponse.json(
    { error: "Buying a domain here is coming soon. For now, connect a domain you already own.", code: "NOT_AVAILABLE" },
    { status: 501 }
  );
}
