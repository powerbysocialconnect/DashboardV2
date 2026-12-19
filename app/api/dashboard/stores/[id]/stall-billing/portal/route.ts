import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createBillingPortal, loadStallSubscription } from "@/lib/stalls/stallBilling";
import { billingErrorResponse, billingFail, openBillingStall } from "@/lib/stalls/billingRoute";

type Props = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    const opened = await openBillingStall(id);
    if ("error" in opened) return opened.error;
    const { access, store } = opened;
    if (access.isAdmin && access.user.id !== store.owner_id) {
      return billingFail("Only the stall owner can manage billing.", 403);
    }
    const existing = await loadStallSubscription(access.admin, id);
    return NextResponse.json(
      await createBillingPortal({ stripe, admin: access.admin, origin: req.nextUrl.origin }, { store, existing })
    );
  } catch (err) {
    return billingErrorResponse(err);
  }
}
