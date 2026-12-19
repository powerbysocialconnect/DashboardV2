import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireMerchantStore } from "@/lib/domains/auth";
import { callBillingApi } from "@/lib/domains/billingApi";
import {
  DOMAIN_ADDON_SLUG,
  INCLUDED_DOMAIN_NOTE_PREFIX,
  parsePurchasableDomain,
  resolveDomainOffer,
  type DomainPurchaseRow,
} from "@/lib/domains/purchase";
import { DomainServiceError } from "@/lib/domains/service";
import { siteSubscription } from "@/lib/billing/siteSubscription";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";

const SUBSCRIPTION_FIELDS = "subscription_plan, subscription_status, subscription_frequency, stripe_subscription_id";

/** The offer follows the plan of the chosen site. Only the owner pays, so staff viewing a store can't buy on their behalf. */
async function loadOffer(requestedStoreId: string | null) {
  const { user, store } = await requireMerchantStore(requestedStoreId);
  if (store.owner_id !== user.id) {
    throw new DomainServiceError("Only the store owner can get a domain.", 403, "FORBIDDEN");
  }

  const admin = createAdminClient();
  const [profile, billing, sites, purchases, note] = await Promise.all([
    admin
      .from("profiles")
      .select(SUBSCRIPTION_FIELDS)
      .eq("id", user.id)
      .maybeSingle(),
    admin
      .from("store_billing_settings")
      .select(SUBSCRIPTION_FIELDS)
      .eq("store_id", store.id)
      .maybeSingle(),
    admin.from("stores").select("id, current_plan_name").eq("owner_id", user.id).is("trashed_at", null),
    admin
      .from("addon_purchases")
      .select("id, status, details")
      .eq("user_id", user.id)
      .eq("store_id", store.id)
      .eq("addon_slug", DOMAIN_ADDON_SLUG)
      .order("created_at", { ascending: false }),
    admin
      .from("project_notes")
      .select("message")
      .eq("store_id", store.id)
      .eq("sender_role", "customer")
      .like("message", `${INCLUDED_DOMAIN_NOTE_PREFIX}%`)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  // Never offer a paid checkout if we couldn't check what's already been paid for.
  if (profile.error || billing.error || sites.error || purchases.error || note.error) {
    throw new DomainServiceError("We couldn't check your plan. Please try again shortly.", 503, "UNAVAILABLE");
  }

  const subscription = siteSubscription({
    sitePlan: sites.data.find((site: { id: string }) => site.id === store.id)?.current_plan_name,
    billing: billing.data,
    account: profile.data,
    ownerSiteCount: sites.data.length,
  });
  const offer = resolveDomainOffer({
    subscriptionPlan: subscription.plan,
    subscriptionStatus: subscription.status,
    subscriptionFrequency: subscription.frequency,
    subscriptionId: subscription.subscriptionId,
    purchases: (purchases.data || []) as DomainPurchaseRow[],
    includedRequest: note.data?.[0]?.message?.slice(INCLUDED_DOMAIN_NOTE_PREFIX.length).split("\n")[0] || null,
  });

  return { user, store, admin, offer };
}

export async function GET(request: NextRequest) {
  try {
    const { offer } = await loadOffer(request.nextUrl.searchParams.get("storeId"));
    return NextResponse.json({ offer });
  } catch (err) {
    return domainErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = parsePurchasableDomain(body.domain);
    if ("error" in parsed) {
      throw new DomainServiceError(parsed.error, 400, "INVALID_DOMAIN");
    }

    const { user, store, admin, offer } = await loadOffer(typeof body.storeId === "string" ? body.storeId : null);

    if (offer.state === "needs_plan") {
      throw new DomainServiceError("Domains are available on paid monthly and yearly plans.", 400, "NEEDS_PLAN");
    }
    if (offer.state === "requested") {
      throw new DomainServiceError("We already have your domain request.", 409, "ALREADY_REQUESTED");
    }

    if (offer.state === "included" || offer.state === "check_plan") {
      const { error } = await admin.from("project_notes").insert({
        store_id: store.id,
        sender_role: "customer",
        sender_id: user.id,
        message:
          `${INCLUDED_DOMAIN_NOTE_PREFIX}${parsed.domain}` +
          (offer.state === "check_plan"
            ? "\nBilling period not recorded: check whether the plan includes it before registering."
            : ""),
        is_read: false,
        is_urgent: false,
      });
      if (error) throw new DomainServiceError("We couldn't send your request. Please try again.", 500, "NOTE_FAILED");
      return NextResponse.json({ sent: true });
    }

    const {
      data: { session },
    } = await (await createServerSupabaseClient()).auth.getSession();
    if (!session?.access_token) {
      throw new DomainServiceError("Please sign in again.", 401, "UNAUTHORIZED");
    }

    if (offer.state === "awaiting_name") {
      await callBillingApi(
        `/api/billing/addons/${encodeURIComponent(offer.purchaseId)}/details`,
        "PATCH",
        session.access_token,
        { domain: parsed.domain }
      );
      return NextResponse.json({ sent: true });
    }

    const data = await callBillingApi("/api/billing/buy-extras", "POST", session.access_token, {
      addons: [DOMAIN_ADDON_SLUG],
      storeId: store.id,
      domain: parsed.domain,
      returnTo: "store_domain",
    });
    if (typeof data.url !== "string") {
      throw new DomainServiceError("Checkout isn't available right now. Please try again shortly.", 502, "NO_CHECKOUT_URL");
    }
    return NextResponse.json({ url: data.url });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
