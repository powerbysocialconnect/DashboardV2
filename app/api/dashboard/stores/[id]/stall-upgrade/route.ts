import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { proStallKeepsItemLimit } from "@/lib/billing/keptItemLimit";
import { loadUpgradeEligibility, STORE_PRICING_URL, upgradeStallToStore } from "@/lib/stalls/upgrade";
import { billingErrorResponse, billingFail, openBillingStall } from "@/lib/stalls/billingRoute";

type Props = { params: Promise<{ id: string }> };

const NOTES: Record<string, string> = {
  NO_STORE_PLAN: "Pick a Store plan for this stall and it becomes a Store as soon as it's paid.",
  STALL_PLAN_ONLY: "Your plan is a stall plan. Pick a Store plan for this stall and it becomes a Store as soon as it's paid.",
  PAYMENT_PROBLEM: "Your Store plan payment needs attention first. Sort it on PixeoCommerce and your stall becomes a Store once it's paid.",
};

export async function GET(_req: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    const opened = await openBillingStall(id);
    if ("error" in opened) return opened.error;
    const result = await loadUpgradeEligibility(opened.access.admin, opened.store, stripe);
    return NextResponse.json({
      ...result,
      ...(result.eligible ? {} : { message: NOTES[result.reason] }),
      keepsItemLimit: proStallKeepsItemLimit(opened.store),
    });
  } catch (err) {
    return billingErrorResponse(err);
  }
}

/** Never charges. Without a Store plan it points to the pricing page and changes nothing. */
export async function POST(_req: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    const opened = await openBillingStall(id);
    if ("error" in opened) return opened.error;
    const { access, store } = opened;
    if (access.user.id !== store.owner_id) return billingFail("Only the stall owner can upgrade.", 403);
    const result = await loadUpgradeEligibility(access.admin, store, stripe);
    if (!result.eligible) {
      return NextResponse.json(
        { needsPlan: true, url: STORE_PRICING_URL, reason: result.reason, message: NOTES[result.reason] },
        { status: 409 }
      );
    }
    await upgradeStallToStore(access.admin, stripe, store, result.planName);
    return NextResponse.json({ upgraded: true, planName: result.planName });
  } catch (err) {
    return billingErrorResponse(err);
  }
}
