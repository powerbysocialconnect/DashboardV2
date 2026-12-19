import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { mergeStallThemeCatalog, type StallThemeCatalogRow } from "@/lib/stalls/themeShop";
import { createThemeCheckout, loadOwnedThemeCodes } from "@/lib/stalls/stallBilling";
import { billingErrorResponse, billingFail, openBillingStall } from "@/lib/stalls/billingRoute";

type Props = { params: Promise<{ id: string }> };

/** Starts a one-off Stripe Checkout for one theme. The theme code is the only thing taken from the browser. */
export async function POST(req: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    const opened = await openBillingStall(id);
    if ("error" in opened) return opened.error;
    const { access, store } = opened;
    if (access.isAdmin && access.user.id !== store.owner_id) {
      return billingFail("Only the stall owner can buy a theme.", 403);
    }
    const body = (await req.json().catch(() => null)) as { themeCode?: unknown } | null;
    const themeCode = typeof body?.themeCode === "string" ? body.themeCode : "";
    if (!themeCode) return billingFail("Choose a theme.", 400);

    const admin = access.admin;
    const [owned, rows, profile] = await Promise.all([
      loadOwnedThemeCodes(admin, id),
      admin.from("stall_theme_catalog").select("theme_code, price_tier, included_in_plus, pro_only"),
      admin.from("profiles").select("stripe_customer_id").eq("id", store.owner_id).maybeSingle(),
    ]);
    const result = await createThemeCheckout(
      { stripe, admin, origin: req.nextUrl.origin },
      {
        store,
        themeCode,
        catalog: mergeStallThemeCatalog((rows.data ?? []) as StallThemeCatalogRow[]),
        owned,
        customer: { customerId: profile.data?.stripe_customer_id ?? null, email: access.user.email ?? null },
      }
    );
    return NextResponse.json(result);
  } catch (err) {
    return billingErrorResponse(err);
  }
}
