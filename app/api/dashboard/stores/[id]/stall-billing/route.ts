import { NextRequest, NextResponse } from "next/server";
import { formatStallMoney } from "@/lib/stalls/currencies";
import { getStallPlanTier, isGiftedStall } from "@/lib/stalls/plans";
import { getStallPlanStripePriceId, STALL_PLAN_DISPLAY_PRICES } from "@/lib/stalls/stripePrices";
import { loadStallSubscription, stallCurrencyOf } from "@/lib/stalls/stallBilling";
import { billingErrorResponse, openBillingStall } from "@/lib/stalls/billingRoute";

type Props = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    const opened = await openBillingStall(id);
    if ("error" in opened) return opened.error;
    const { access, store } = opened;
    if (access.user.id !== store.owner_id) {
      return NextResponse.json(
        { error: "Only the stall owner can manage stall billing." },
        { status: 403 }
      );
    }
    const sub = await loadStallSubscription(access.admin, id);
    const { currency } = stallCurrencyOf(store);
    const display = STALL_PLAN_DISPLAY_PRICES[currency];
    const gifted = isGiftedStall(store);
    return NextResponse.json({
      tier: getStallPlanTier(store.current_plan_name),
      currency,
      gifted,
      subscription:
        sub && !gifted
          ? {
              tier: sub.tier,
              status: sub.status,
              cancelAtPeriodEnd: sub.cancel_at_period_end,
              currentPeriodEnd: sub.current_period_end,
            }
          : null,
      plans: {
        plus: {
          priceLabel: `${formatStallMoney(display.plusMinor, currency)}/month`,
          available: getStallPlanStripePriceId("plus", currency).priceId !== null,
        },
        pro: {
          priceLabel: `${formatStallMoney(display.proMinor, currency)}/month`,
          available: getStallPlanStripePriceId("pro", currency).priceId !== null,
        },
      },
    });
  } catch (err) {
    return billingErrorResponse(err);
  }
}
