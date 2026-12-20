import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { openDomainStore } from "@/lib/stalls/domainRoute";
import { startDomainPurchase } from "@/lib/stalls/domainPurchase";
import { autoRegistrar } from "@/lib/stalls/domainRegistrar";
import { domainPurchaseOn } from "@/lib/stalls/domains";
import { purchaseFail } from "@/lib/stalls/domainPurchaseRoute";

/**
 * Buy a domain for a stall, store or website. Plan-gated by lane, checked here on the server. This only creates the order and the
 * Stripe checkout: nothing is registered until the payment succeeds, and then an admin registers it.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    const opened = await openDomainStore(id, { requireAllowed: true });
    if ("error" in opened) return opened.error;
    if (!domainPurchaseOn()) {
      return NextResponse.json({ error: "Buying a domain is not switched on yet.", code: "NOT_AVAILABLE" }, { status: 501 });
    }
    const { access, store } = opened;
    if (access.isAdmin && access.user.id !== store.owner_id) {
      return NextResponse.json({ error: "Only the owner can buy a domain.", code: "OWNER_ONLY" }, { status: 403 });
    }
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const admin = access.admin;
    const [{ data: sub }, { data: profile }] = await Promise.all([
      admin.from("stall_subscriptions").select("stripe_customer_id").eq("store_id", store.id).maybeSingle(),
      admin.from("profiles").select("stripe_customer_id").eq("id", store.owner_id).maybeSingle(),
    ]);
    const out = await startDomainPurchase(
      { stripe, admin, origin: req.nextUrl.origin, registrar: await autoRegistrar() },
      {
        store,
        lane: opened.lane,
        userId: store.owner_id,
        customer: {
          customerId:
            (sub as { stripe_customer_id?: string | null } | null)?.stripe_customer_id ??
            (profile as { stripe_customer_id?: string | null } | null)?.stripe_customer_id ??
            null,
          email: access.user.email ?? null,
        },
        domain: typeof body?.domain === "string" ? body.domain : "",
        expectedPriceMinor: Number(body?.expectedPriceMinor),
        contact: body?.contact,
        acceptTerms: body?.acceptTerms === true,
      }
    );
    return NextResponse.json(out, { status: 201 });
  } catch (err) {
    return purchaseFail(err);
  }
}
