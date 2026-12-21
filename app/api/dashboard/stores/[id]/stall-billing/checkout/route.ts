import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { resolveDemoTheme } from "@/lib/stalls/demoStall";
import { parseStallThemeParam } from "@/lib/stalls/stallEntry";
import { createPlanCheckout, loadStallSubscription } from "@/lib/stalls/stallBilling";
import { billingErrorResponse, billingFail, openBillingStall } from "@/lib/stalls/billingRoute";

type Props = { params: Promise<{ id: string }> };

/** Plus or Pro. Only the plan name comes from the browser; the price is chosen here from the seller's country. */
export async function POST(req: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    const opened = await openBillingStall(id);
    if ("error" in opened) return opened.error;
    const { access, store } = opened;
    if (access.isAdmin && access.user.id !== store.owner_id) {
      return billingFail("Only the stall owner can change the plan.", 403);
    }
    const body = (await req.json().catch(() => null)) as { tier?: unknown; theme?: unknown } | null;
    const tier = body?.tier === "plus" || body?.tier === "pro" ? body.tier : null;
    if (!tier) return billingFail("Choose Plus or Pro.", 400);
    const parsedTheme = typeof body?.theme === "string" ? parseStallThemeParam(body.theme) : null;
    const theme = parsedTheme ? resolveDemoTheme(parsedTheme)?.code ?? null : null;

    const admin = access.admin;
    const [existing, profile] = await Promise.all([
      loadStallSubscription(admin, id),
      admin.from("profiles").select("stripe_customer_id").eq("id", store.owner_id).maybeSingle(),
    ]);
    const result = await createPlanCheckout(
      { stripe, admin, origin: req.nextUrl.origin },
      {
        store,
        tier,
        existing,
        theme,
        customer: {
          customerId: existing?.stripe_customer_id ?? profile.data?.stripe_customer_id ?? null,
          email: access.user.email ?? null,
        },
      }
    );
    return NextResponse.json(result);
  } catch (err) {
    return billingErrorResponse(err);
  }
}
