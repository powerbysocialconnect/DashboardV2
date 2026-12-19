"use client";

import { useEffect, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import type { Store, StoreBillingSettings } from "@/types/database";
import { formatDate } from "@/lib/utils";
import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { cn } from "@/lib/utils";
import {
  STORE_PLAN_OFFERS,
  WEBSITE_PLAN_OFFERS,
  accountBillingUrl,
  comingSoonUrl,
  formatGbp,
  highlightedOfferKey,
  offerAction,
  planChangeUrl,
  resolveCurrentStorePlan,
  resolveCurrentWebsitePlan,
  type OfferAction,
} from "@/lib/billing/storePlanOffers";
import { WEBSITE_PLANS_LIVE } from "@/lib/billing/websitePlans";
import { planIncludesReviews } from "@/lib/billing/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { AlertCircle, Check, Clock, ExternalLink, Receipt } from "lucide-react";

type Tone = "ok" | "warn" | "bad" | "muted";

function statusInfo(status: string | null): { label: string; tone: Tone } {
  switch (status) {
    case "active":
    case "free":
      return { label: "Active", tone: "ok" };
    case "trialing":
      return { label: "Free trial", tone: "ok" };
    case "grace":
      return { label: "Active", tone: "ok" };
    case "past_due":
    case "unpaid":
      return { label: "Payment overdue", tone: "bad" };
    case "canceled":
    case "cancelled":
      return { label: "Cancelled", tone: "warn" };
    case "suspended":
      return { label: "Suspended", tone: "bad" };
    default:
      return { label: "No subscription", tone: "muted" };
  }
}

const TONE_CLASS: Record<Tone, string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
  warn: "border-amber-200 bg-amber-50 text-amber-800",
  bad: "border-red-200 bg-red-50 text-red-700",
  muted: "border-border bg-muted text-muted-foreground",
};

const ACTION_LABEL: Record<Exclude<OfferAction, "current" | "coming-soon">, (name: string) => string> = {
  upgrade: (name) => `Upgrade to ${name}`,
  switch: (name) => `Switch to ${name}`,
  choose: (name) => `Choose ${name}`,
};

function readRequestedPlan(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("plan");
}

// Literal classes so Tailwind keeps them: rows of 4 for 8 cards, 5 for 5, 3 otherwise.
function gridClass(count: number): string {
  if (count === 5) return "md:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-5";
  if (count === 8 || count === 4) return "md:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-4";
  return "md:grid-cols-2 xl:grid-cols-3";
}

export default function BillingPage() {
  const supabase = createClient();
  const w = useSiteWords();
  const [store, setStore] = useState<Store | null>(null);
  const [billing, setBilling] = useState<StoreBillingSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [requestedPlan, setRequestedPlan] = useState<string | null>(null);
  const [cancelAddonBusy, setCancelAddonBusy] = useState(false);
  const [addonNotice, setAddonNotice] = useState<string | null>(null);

  useEffect(() => {
    setRequestedPlan(readRequestedPlan());
  }, []);

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      const { data: storeData } = await supabase
        .from("stores")
        .select("*")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!storeData) {
        setLoading(false);
        return;
      }
      setStore(storeData as Store);

      const { data: billingData } = await supabase
        .from("store_billing_settings")
        .select("*")
        .eq("store_id", storeData.id)
        .limit(1)
        .maybeSingle();
      if (billingData) setBilling(billingData as StoreBillingSettings);

      setLoading(false);
    }
    init();
  }, [supabase]);

  if (loading) {
    return (
      <div className="space-y-8">
        <div>
          <Skeleton className="mb-2 h-9 w-56" />
          <Skeleton className="h-5 w-80" />
        </div>
        <Skeleton className="h-40" />
        <div className={cn("grid gap-4", gridClass(STORE_PLAN_OFFERS.length))}>
          {Array.from({ length: STORE_PLAN_OFFERS.length }).map((_, i) => (
            <Skeleton key={i} className="h-96" />
          ))}
        </div>
      </div>
    );
  }

  // stores.current_plan_name is what the shop is entitled to (Stripe sync and admin plan changes write it).
  const planName = store?.current_plan_name ?? billing?.plan_name;
  // Websites (site mode) see website plans and website wording; stores see store plans.
  // Part of the website plans switch: while it is off this page stays exactly as it was.
  const siteName = store?.name?.trim() || store?.subdomain || null;
  const isWebsite = WEBSITE_PLANS_LIVE && isSiteModeStore(store, { planName });
  const offers = isWebsite ? WEBSITE_PLAN_OFFERS : STORE_PLAN_OFFERS;
  const current = isWebsite ? resolveCurrentWebsitePlan(planName) : resolveCurrentStorePlan(planName);
  const requested = highlightedOfferKey(requestedPlan, offers);
  const status = statusInfo(
    current.label === null ? null : billing?.billing_status || store?.billing_status || null
  );
  const trialEnd = store?.trial_ends_at || billing?.trial_end || null;
  const trialActive = trialEnd ? new Date(trialEnd).getTime() > Date.now() : false;
  // A plan that our team gave after a subscription ended has an old end date, not a renewal.
  const renews = billing?.subscription_status === "active" || billing?.subscription_status === "trialing";
  const renewsAt = renews ? billing?.subscription_current_period_end || null : null;
  const frequency = billing?.subscription_frequency;

  let detail: string;
  if (current.label === null) {
    detail = w.site === "website" ? "Pick a plan below to get every feature your website needs." : "Pick a plan below to start selling with every feature you need.";
  } else if (trialActive && trialEnd) {
    detail = `Free trial ends ${formatDate(trialEnd)}.`;
  } else if (status.tone === "bad") {
    detail = `Update your payment details to keep your ${w.site === "website" ? "website" : "shop"} open.`;
  } else if (renewsAt && status.tone === "ok") {
    detail = `${frequency === "yearly" ? "Renews yearly" : frequency === "monthly" ? "Renews monthly" : "Renews"} on ${formatDate(renewsAt)}.`;
  } else {
    detail = "Change your plan at any time. Upgrades apply straight away.";
  }

  const reviewsIncludedAndAddonActive =
    planIncludesReviews(planName) &&
    Boolean((store as { reviews_addon_active?: boolean | null } | null)?.reviews_addon_active);

  async function handleCancelReviewsAddon() {
    if (!store?.id || cancelAddonBusy) return;
    setCancelAddonBusy(true);
    setAddonNotice(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${store.id}/reviews-addon`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAddonNotice(json?.error || "Could not cancel the Reviews add-on.");
        return;
      }
      setStore((prev) =>
        prev
          ? ({
              ...prev,
              reviews_addon_active: false,
              reviews_addon_subscription_id: null,
              reviews_addon_subscription_item_id: null,
            } as Store)
          : prev
      );
      setAddonNotice(
        "Reviews add-on cancelled straight away; any unused time is credited. Customer reviews remain included in your current plan."
      );
    } catch {
      setAddonNotice("Could not cancel the Reviews add-on.");
    } finally {
      setCancelAddonBusy(false);
    }
  }

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Plan and billing</h1>
        <p className="mt-1 text-muted-foreground">
          Your plan, what it includes, and how to change it.
        </p>
      </div>

      {reviewsIncludedAndAddonActive && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              Your plan now includes customer reviews. Cancel the Reviews add-on straight away so you aren&apos;t charged twice; any unused time is credited.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cancelAddonBusy}
            onClick={handleCancelReviewsAddon}
            className="shrink-0"
          >
            {cancelAddonBusy ? "Cancelling…" : "Cancel £10/mo add-on"}
          </Button>
        </div>
      )}

      {addonNotice && (
        <p role="status" className="text-sm text-muted-foreground">
          {addonNotice}
        </p>
      )}

      {/* Current plan */}
      <Card data-testid="current-plan-card">
        <CardContent className="flex flex-col gap-6 p-6 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
              Current plan{siteName && ` for ${siteName}`}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <p className="text-2xl font-semibold tracking-tight">
                {current.label ?? "No plan yet"}
              </p>
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                  TONE_CLASS[status.tone]
                )}
              >
                {status.label}
              </span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
          </div>
          <Button asChild variant="outline" className="w-full shrink-0 md:w-auto">
            <a href={accountBillingUrl(store?.id)} target="_blank" rel="noopener noreferrer">
              Manage billing
              <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
            </a>
          </Button>
        </CardContent>
      </Card>

      {/* Plans */}
      <section aria-labelledby="plans-heading" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="plans-heading" className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">
              {current.label === null ? "Choose a plan" : "Change plan"}
              {siteName && ` for ${siteName}`}
            </h2>
            <p className="text-sm text-muted-foreground">
              Prices in GBP. Pay yearly and get about two months free.
            </p>
          </div>
        </div>

        <div className={cn("grid gap-4", gridClass(offers.length))} data-testid="plan-offers">
          {offers.map((offer) => {
            const action = offerAction(current, offer);
            const isCurrent = action === "current";
            const isRequested = requested === offer.key && !isCurrent;
            return (
              <Card
                key={offer.key}
                data-testid={`plan-offer-${offer.key}`}
                className={cn(
                  "flex flex-col",
                  isCurrent && "border-foreground/30 bg-muted/40",
                  isRequested && "border-foreground ring-1 ring-foreground"
                )}
              >
                <CardContent className="flex flex-1 flex-col p-6">
                  <div className="flex min-h-6 items-center justify-between gap-2">
                    <h3 className="text-base font-semibold">{offer.name}</h3>
                    {isCurrent && (
                      <span className="rounded-full border bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        Your plan
                      </span>
                    )}
                    {isRequested && (
                      <span className="rounded-full bg-foreground px-2 py-0.5 text-xs font-medium text-background">
                        Unlocks this
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm md:min-h-10 text-muted-foreground">{offer.description}</p>

                  <div className="mt-5">
                    <p className="flex items-baseline gap-1">
                      <span className="text-3xl font-semibold tracking-tight">
                        {formatGbp(offer.priceMonthly)}
                      </span>
                      <span className="text-sm text-muted-foreground">/ month</span>
                      {action === "coming-soon" && (
                        <span className="ml-auto inline-flex shrink-0 self-center items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          Coming soon
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      or {formatGbp(offer.priceYearly)} a year
                    </p>
                  </div>

                  <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                    {offer.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-foreground" aria-hidden="true" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6">
                    {isCurrent ? (
                      <Button variant="outline" className="w-full" disabled>
                        Current plan
                      </Button>
                    ) : action === "coming-soon" ? (
                      <Button asChild variant="outline" className="w-full">
                        <a href={comingSoonUrl(offer.checkoutSlug)} target="_blank" rel="noopener noreferrer">
                          Tell me when it&apos;s ready
                        </a>
                      </Button>
                    ) : (
                      <Button
                        asChild
                        variant={action === "switch" ? "outline" : "default"}
                        className="w-full"
                      >
                        <a href={planChangeUrl(offer.checkoutSlug, store?.id)} target="_blank" rel="noopener noreferrer">
                          {ACTION_LABEL[action](offer.name)}
                        </a>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <p className="text-xs text-muted-foreground">
          Payment is handled securely by Stripe on your PixeoCommerce account. Sign in with the same
          email you use here. Your {isWebsite ? "website" : "shop"} updates as soon as the payment goes through.
        </p>
      </section>

      {/* Invoices */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted/50">
              <Receipt className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold">Invoices and receipts</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Your invoices are kept in your PixeoCommerce account. Questions? Email{" "}
                <a
                  href="mailto:support@pixeocommerce.com"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  support@pixeocommerce.com
                </a>
                .
              </p>
            </div>
          </div>
          <Button asChild variant="outline" className="w-full shrink-0 md:w-auto">
            <a href={accountBillingUrl(store?.id)} target="_blank" rel="noopener noreferrer">
              View invoices
              <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
            </a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
