"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  SlidersHorizontal,
  Star,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { resolveReviewsAddonConfirmBanner } from "@/lib/reviews/plan";
import { ui } from "@/components/dashboard/dashboard-shell";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { REVIEWS_PAUSED_MESSAGE } from "@/lib/reviews/plan";
import type { DashboardReview, ReviewStatus } from "@/lib/reviews/types";

interface ReviewsPayload {
  storeName: string;
  planName: string | null;
  hasAccess: boolean;
  includedInPlan: boolean;
  websiteOnly: boolean;
  canPurchaseAddon: boolean;
  addonActive: boolean;
  settings: {
    reviewsEnabled: boolean;
    autoPublish: boolean;
    requestEmailEnabled: boolean;
  };
  counts: {
    all: number;
    pending: number;
    published: number;
    hidden: number;
  };
  products: Array<{ id: string; name: string }>;
  reviews: DashboardReview[];
}

const STATUS_LABEL: Record<ReviewStatus, string> = {
  pending: "Pending",
  published: "Published",
  hidden: "Hidden",
};

const STATUS_STYLE: Record<ReviewStatus, string> = {
  pending: "bg-[#FFF4DB] text-[#6B4A00] border-[#F0D594]",
  published: "bg-[#E4F4E8] text-[#14532D] border-[#B6E0C2]",
  hidden: "bg-[#F5F3F1] text-[#4A433F] border-[#E5E0DA]",
};

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : dateFormat.format(d);
}

function StarRow({ rating }: { rating: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={cn(
            "h-4 w-4",
            i <= rating
              ? "fill-[#141312] text-[#141312]"
              : "fill-none text-[#D6CFC8]"
          )}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export default function DashboardReviewsPage() {
  const [storeId, setStoreId] = useState<string | null>(null);
  const [data, setData] = useState<ReviewsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    tone: "ok" | "info" | "err";
    text: string;
  } | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<"all" | ReviewStatus>("all");
  const [ratingFilter, setRatingFilter] = useState<string>("all");
  const [productFilter, setProductFilter] = useState<string>("all");
  const [verifiedFilter, setVerifiedFilter] = useState<string>("all");
  const [dateSort, setDateSort] = useState<"newest" | "oldest">("newest");

  // Action states
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [cancelAddonBusy, setCancelAddonBusy] = useState(false);
  const [confirmCancelAddonOpen, setConfirmCancelAddonOpen] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState<string | null>(null);
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState<string>("");
  const [deletingReview, setDeletingReview] = useState<DashboardReview | null>(null);

  const loadReviews = useCallback(async (id: string) => {
    const res = await fetch(`/api/dashboard/stores/${id}/reviews`, {
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error || "Could not load reviews");
    }
    setData(json as ReviewsPayload);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        const { data: store } = await supabase
          .from("stores")
          .select("id")
          .eq(...(await activeStoreFilter(user.id)))
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!store?.id) return;
        setStoreId(store.id);

        // Handle return from Stripe Checkout for the £10/month Reviews add-on
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const addonSuccess = params.get("reviews_addon_success") === "true";
          const sessionId = params.get("session_id");
          const addonCanceled = params.get("reviews_addon_canceled") === "true";

          if (addonSuccess && sessionId) {
            try {
              const confirmRes = await fetch(
                `/api/dashboard/stores/${store.id}/reviews-addon?session_id=${encodeURIComponent(
                  sessionId
                )}`,
                { cache: "no-store" }
              );
              const confirmJson = (await confirmRes.json().catch(() => ({}))) as {
                code?: string;
              };
              setBanner(
                resolveReviewsAddonConfirmBanner({
                  ok: confirmRes.ok,
                  status: confirmRes.status,
                  code: confirmJson?.code ?? null,
                })
              );
            } catch {
              setBanner(
                resolveReviewsAddonConfirmBanner({
                  ok: false,
                  status: null,
                  code: null,
                })
              );
            }
            window.history.replaceState({}, "", "/dashboard/reviews");
          } else if (addonCanceled) {
            setBanner({
              tone: "info",
              text: "Checkout was cancelled. No charge was made.",
            });
            window.history.replaceState({}, "", "/dashboard/reviews");
          }
        }

        await loadReviews(store.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load reviews");
      } finally {
        setLoading(false);
      }
    })();
  }, [loadReviews]);

  const filteredReviews = useMemo(() => {
    const list = data?.reviews ?? [];
    const matching = list.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (ratingFilter !== "all" && r.rating !== Number(ratingFilter)) return false;
      if (productFilter !== "all" && r.productId !== productFilter) return false;
      if (verifiedFilter === "verified" && !r.verified) return false;
      if (verifiedFilter === "unverified" && r.verified) return false;
      return true;
    });
    return [...matching].sort((a, b) => {
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      return dateSort === "newest" ? tb - ta : ta - tb;
    });
  }, [data?.reviews, statusFilter, ratingFilter, productFilter, verifiedFilter, dateSort]);

  async function handleCancelRedundantAddon() {
    if (!storeId || cancelAddonBusy) return;
    setCancelAddonBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/reviews-addon`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({
          tone: "err",
          text: json?.error || "Could not cancel the Reviews add-on.",
        });
        return;
      }
      setBanner({
        tone: "ok",
        text: data?.includedInPlan
          ? "Reviews add-on cancelled. Reviews stay active because they are included in your plan, and any unused time is credited."
          : "Reviews add-on cancelled. Reviews turned off straight away, any unused time is credited, and your saved reviews are kept safely.",
      });
      setConfirmCancelAddonOpen(false);
      await loadReviews(storeId);
    } catch {
      setBanner({
        tone: "err",
        text: "Could not cancel the Reviews add-on.",
      });
    } finally {
      setCancelAddonBusy(false);
    }
  }

  async function handleStartAddonCheckout() {
    if (!storeId || checkoutBusy) return;
    setCheckoutBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/reviews-addon`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({
          tone: "err",
          text: json?.error || "Could not start Reviews add-on checkout.",
        });
        return;
      }
      if (json?.url) {
        window.location.href = json.url;
      } else {
        setBanner({
          tone: "err",
          text: "Checkout link was not returned. Please try again.",
        });
      }
    } catch {
      setBanner({
        tone: "err",
        text: "Network error while starting checkout. Please try again.",
      });
    } finally {
      setCheckoutBusy(false);
    }
  }

  async function handleToggleSetting(
    key: "reviewsEnabled" | "autoPublish" | "requestEmailEnabled",
    nextVal: boolean
  ) {
    if (!storeId || settingsBusy) return;
    setSettingsBusy(key);
    setBanner(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/reviews`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: nextVal }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({
          tone: "err",
          text: json?.error || "Could not save setting.",
        });
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              settings: { ...prev.settings, [key]: nextVal },
            }
          : prev
      );
    } catch {
      setBanner({ tone: "err", text: "Could not save setting. Please try again." });
    } finally {
      setSettingsBusy(null);
    }
  }

  async function handleUpdateReview(
    reviewId: string,
    payload: { status?: ReviewStatus; ownerReply?: string | null }
  ) {
    if (!storeId || busyReviewId) return;
    setBusyReviewId(reviewId);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/dashboard/stores/${storeId}/reviews/${reviewId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({
          tone: "err",
          text: json?.error || "Could not update review.",
        });
        return;
      }
      if ("ownerReply" in payload) {
        setReplyingId(null);
        setReplyDraft("");
      }
      await loadReviews(storeId);
    } catch {
      setBanner({ tone: "err", text: "Could not update review. Please try again." });
    } finally {
      setBusyReviewId(null);
    }
  }

  async function handleDeleteReview(review: DashboardReview) {
    if (!storeId || busyReviewId) return;
    setBusyReviewId(review.id);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/dashboard/stores/${storeId}/reviews/${review.id}`,
        { method: "DELETE" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({
          tone: "err",
          text: json?.error || "Could not delete review.",
        });
        return;
      }
      setDeletingReview(null);
      await loadReviews(storeId);
    } catch {
      setBanner({ tone: "err", text: "Could not delete review. Please try again." });
    } finally {
      setBusyReviewId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className={cn(ui.skeleton, "h-10 w-48")} />
        <div className={cn(ui.skeleton, "h-36 w-full")} />
        <div className={cn(ui.skeleton, "h-28 w-full")} />
      </div>
    );
  }

  if (error || !storeId || !data) {
    return (
      <div className={cn(ui.panel, "p-6")}>
        <p role="alert" className={ui.error}>
          {error || "We could not load reviews for this store."}
        </p>
      </div>
    );
  }

  const bannerBox = banner && (
    <div
      role={banner.tone === "err" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
        banner.tone === "ok" &&
          "border-[#B6E0C2] bg-[#E4F4E8] text-[#14532D]",
        banner.tone === "info" &&
          "border-[#E5E0DA] bg-[#F5F3F1] text-[#141312]",
        banner.tone === "err" &&
          "border-[#F3B7B7] bg-[#FDF2F2] text-[#A32929]"
      )}
    >
      {banner.tone === "ok" ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>{banner.text}</span>
    </div>
  );

  // Website-only plan: not offered
  if (data.websiteOnly) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className={ui.heading}>Reviews</h1>
          <p className={cn(ui.muted, "mt-1")}>
            Customer product reviews are only available on online store plans.
          </p>
        </div>
        <div className={cn(ui.panel, "p-6 text-sm text-[#6B625D]")}>
          Your website includes editable testimonial sections in the theme editor instead of product reviews.
        </div>
      </div>
    );
  }

  // Locked state on lower shop plans (without active Reviews add-on)
  if (!data.hasAccess) {
    const hasSavedReviews = data.counts.all > 0;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className={ui.heading}>Reviews</h1>
            <p className={cn(ui.muted, "mt-1")}>
              Build buyer confidence with verified star ratings and customer feedback.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0DA] bg-[#F5F3F1] px-3 py-1 text-xs font-medium text-[#4A433F]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Add-on or Premium plan
          </span>
        </div>

        {bannerBox}

        {hasSavedReviews && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-[#F0D594] bg-[#FFF4DB] px-4 py-3.5 text-sm text-[#6B4A00]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium">{REVIEWS_PAUSED_MESSAGE}</p>
              <p className="mt-0.5 text-xs opacity-90">
                Your {data.counts.all}{" "}
                {data.counts.all === 1 ? "saved review is" : "saved reviews are"} kept safely
                and will appear on your store again as soon as Reviews is active.
              </p>
            </div>
          </div>
        )}

        <div className={cn(ui.panel, "overflow-hidden")}>
          <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
            <div className="space-y-5">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F3F1] text-[#141312]">
                <Star className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#141312]">
                  Turn happy buyers into your best sales channel
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#6B625D]">
                  Show verified star ratings on every product card and product page, automatically
                  invite customers to review after fulfilment, and moderate or reply in one place.
                </p>
              </div>
              <ul className="space-y-2.5 text-sm text-[#141312]">
                {[
                  "Star ratings on product pages, product cards, and Google search results",
                  "Verified buyer badges matched automatically to paid orders",
                  "One automatic post-fulfilment review request email per order",
                  "Full moderation: approve before publishing, hide, delete, and reply as your store",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#141312]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-4 rounded-xl border border-[#E5E0DA] bg-[#FAFAFA] p-5 sm:p-6">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6B625D]">
                  Choose how to unlock
                </p>
                <p className="text-lg font-semibold text-[#141312]">
                  Add Reviews for £10/month
                </p>
                <p className="text-xs text-[#6B625D]">
                  Cancel any time. Reviews turn off straight away, any unused time is credited, and saved reviews are never deleted.
                </p>
              </div>

              <div className="flex flex-col gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleStartAddonCheckout}
                  disabled={checkoutBusy}
                  className={cn(ui.primary, "w-full")}
                >
                  {checkoutBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Opening checkout...
                    </>
                  ) : (
                    <>
                      Add Reviews £10/month
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>

                <Link
                  href="/dashboard/billing?plan=premium-store"
                  className={cn(ui.button, "w-full")}
                >
                  Upgrade to Premium Store
                </Link>
              </div>

              <p className="text-center text-xs text-[#6B625D]">
                Reviews are included at no extra cost on Premium Store, Pro Store, and higher plans.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active state: owner moderation dashboard
  const statusTabs: Array<{ key: "all" | ReviewStatus; label: string; count: number }> = [
    { key: "all", label: "All", count: data.counts.all },
    { key: "pending", label: "Pending", count: data.counts.pending },
    { key: "published", label: "Published", count: data.counts.published },
    { key: "hidden", label: "Hidden", count: data.counts.hidden },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={ui.heading}>Reviews</h1>
          <p className={cn(ui.muted, "mt-1")}>
            Approve, hide, or reply to customer product reviews for {data.storeName}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B6E0C2] bg-[#E4F4E8] px-3 py-1 text-xs font-medium text-[#14532D]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {data.includedInPlan ? "Included in plan" : "Reviews add-on (£10/mo)"}
          </span>
          {!data.includedInPlan && data.addonActive && (
            <button
              type="button"
              disabled={cancelAddonBusy}
              onClick={() => setConfirmCancelAddonOpen(true)}
              className="inline-flex items-center rounded-full border border-[#E5E0DA] bg-white px-3 py-1 text-xs font-medium text-[#4A433F] hover:bg-[#F5F3F1] disabled:opacity-50"
            >
              Cancel add-on
            </button>
          )}
        </div>
      </div>

      {bannerBox}

      {data.includedInPlan && data.addonActive && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-lg border border-[#F0D594] bg-[#FFF8E6] px-4 py-3 text-sm text-[#5C3F00] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              Your plan now includes customer reviews. Cancel the Reviews add-on straight away so you aren&apos;t charged twice; any unused time is credited.
            </p>
          </div>
          <button
            type="button"
            disabled={cancelAddonBusy}
            onClick={handleCancelRedundantAddon}
            className={cn(ui.button, "shrink-0 whitespace-nowrap")}
          >
            {cancelAddonBusy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Cancelling…
              </>
            ) : (
              "Cancel £10/mo add-on"
            )}
          </button>
        </div>
      )}

      {/* Settings card */}
      <section aria-label="Review settings" className={cn(ui.panel, "p-5 sm:p-6")}>
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#141312]">
          <SlidersHorizontal className="h-4 w-4 text-[#6B625D]" aria-hidden="true" />
          <span>Review settings</span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex items-start justify-between gap-4 rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#141312]">
                Show reviews on store
              </p>
              <p className="mt-0.5 text-xs text-[#6B625D]">
                Display star ratings on product cards and the review form on product pages.
              </p>
            </div>
            <Switch
              checked={data.settings.reviewsEnabled}
              disabled={settingsBusy !== null}
              aria-label="Show reviews on store"
              onCheckedChange={(checked) =>
                handleToggleSetting("reviewsEnabled", checked)
              }
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#141312]">
                Publish new reviews automatically
              </p>
              <p className="mt-0.5 text-xs text-[#6B625D]">
                Off by default so you can approve reviews before shoppers see them.
              </p>
            </div>
            <Switch
              checked={data.settings.autoPublish}
              disabled={settingsBusy !== null}
              aria-label="Publish new reviews automatically"
              onCheckedChange={(checked) =>
                handleToggleSetting("autoPublish", checked)
              }
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#141312] flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#6B625D]" aria-hidden="true" />
                Review request email
              </p>
              <p className="mt-0.5 text-xs text-[#6B625D]">
                Send one &ldquo;How was your order?&rdquo; email when you mark an order fulfilled.
              </p>
            </div>
            <Switch
              checked={data.settings.requestEmailEnabled}
              disabled={settingsBusy !== null}
              aria-label="Send review request email after fulfilment"
              onCheckedChange={(checked) =>
                handleToggleSetting("requestEmailEnabled", checked)
              }
            />
          </div>
        </div>
      </section>

      {/* Filter bar */}
      <section aria-label="Filter reviews" className={cn(ui.panel, "p-4 sm:p-5 space-y-4")}>
        {/* Status tabs */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Review status">
          {statusTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.key)}
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "border-[#141312] bg-[#141312] text-white"
                    : "border-[#E5E0DA] bg-white text-[#4A433F] hover:bg-[#F5F3F1]"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[#F5F3F1] text-[#6B625D]"
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Secondary filters: stars, product, verified, date */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-rating" className="mb-1 block text-xs font-medium text-[#6B625D]">
              Rating
            </label>
            <select
              id="filter-rating"
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#D6CFC8] bg-white px-3 text-sm text-[#141312]"
            >
              <option value="all">All ratings</option>
              <option value="5">5 stars</option>
              <option value="4">4 stars</option>
              <option value="3">3 stars</option>
              <option value="2">2 stars</option>
              <option value="1">1 star</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-product" className="mb-1 block text-xs font-medium text-[#6B625D]">
              Product
            </label>
            <select
              id="filter-product"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#D6CFC8] bg-white px-3 text-sm text-[#141312]"
            >
              <option value="all">All products</option>
              {data.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-verified" className="mb-1 block text-xs font-medium text-[#6B625D]">
              Buyer status
            </label>
            <select
              id="filter-verified"
              value={verifiedFilter}
              onChange={(e) => setVerifiedFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#D6CFC8] bg-white px-3 text-sm text-[#141312]"
            >
              <option value="all">All reviewers</option>
              <option value="verified">Verified buyers only</option>
              <option value="unverified">Unverified only</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-date" className="mb-1 block text-xs font-medium text-[#6B625D]">
              Sort by date
            </label>
            <select
              id="filter-date"
              value={dateSort}
              onChange={(e) => setDateSort(e.target.value as "newest" | "oldest")}
              className="h-10 w-full rounded-lg border border-[#D6CFC8] bg-white px-3 text-sm text-[#141312]"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
        </div>
      </section>

      {/* Review list */}
      {filteredReviews.length === 0 ? (
        <div className={cn(ui.panel, "p-10 text-center space-y-2")}>
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F5F3F1] text-[#6B625D]">
            <Star className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-base font-medium text-[#141312]">
            {data.counts.all === 0
              ? "No customer reviews yet"
              : "No reviews match these filters"}
          </p>
          <p className="text-sm text-[#6B625D]">
            {data.counts.all === 0
              ? "When shoppers leave a review on a product page, it will appear here for you to moderate."
              : "Try clearing one of the filters above to see more reviews."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReviews.map((review) => {
            const isBusy = busyReviewId === review.id;
            const isReplying = replyingId === review.id;
            return (
              <article
                key={review.id}
                className={cn(ui.panel, "p-5 sm:p-6 space-y-4")}
              >
                {/* Top metadata row */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StarRow rating={review.rating} />
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                          STATUS_STYLE[review.status]
                        )}
                      >
                        {STATUS_LABEL[review.status]}
                      </span>
                      {review.verified && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E0DA] bg-[#FAFAFA] px-2.5 py-0.5 text-xs font-medium text-[#141312]">
                          <BadgeCheck className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
                          Verified buyer
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6B625D]">
                      <span className="font-medium text-[#141312]">
                        {review.productName}
                      </span>{" "}
                      &middot; {formatReviewDate(review.createdAt)}
                    </p>
                  </div>

                  {/* Moderation actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {review.status !== "published" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleUpdateReview(review.id, { status: "published" })
                        }
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#141312] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#332E2A] disabled:opacity-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Publish
                      </button>
                    )}
                    {review.status !== "hidden" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleUpdateReview(review.id, { status: "hidden" })
                        }
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E5E0DA] bg-white px-3 py-1.5 text-xs font-medium text-[#141312] hover:bg-[#F5F3F1] disabled:opacity-50"
                      >
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Hide
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        if (isReplying) {
                          setReplyingId(null);
                          setReplyDraft("");
                        } else {
                          setReplyingId(review.id);
                          setReplyDraft(review.ownerReply || "");
                        }
                      }}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E5E0DA] bg-white px-3 py-1.5 text-xs font-medium text-[#141312] hover:bg-[#F5F3F1] disabled:opacity-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      {review.ownerReply ? "Edit reply" : "Reply"}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setDeletingReview(review)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E5E0DA] bg-white px-3 py-1.5 text-xs font-medium text-[#A32929] hover:bg-[#FDF2F2] disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </div>

                {/* Review content */}
                <div className="space-y-1.5">
                  {review.title && (
                    <h2 className="text-base font-semibold text-[#141312]">
                      {review.title}
                    </h2>
                  )}
                  <p className="text-sm leading-relaxed text-[#2D2926] whitespace-pre-line">
                    {review.body}
                  </p>
                </div>

                {/* Author */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B625D]">
                  <span className="font-medium text-[#141312]">
                    {review.authorName}
                  </span>
                  <span>{review.authorEmail} (private)</span>
                </div>

                {/* Existing owner reply */}
                {review.ownerReply && !isReplying && (
                  <div className="rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-4 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#141312]">
                        Reply from {data.storeName}
                      </span>
                      {review.ownerReplyAt && (
                        <span className="text-[#6B625D]">
                          {formatReviewDate(review.ownerReplyAt)}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#2D2926] whitespace-pre-line">
                      {review.ownerReply}
                    </p>
                  </div>
                )}

                {/* Inline reply editor */}
                {isReplying && (
                  <div className="rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-4 space-y-3">
                    <label
                      htmlFor={`reply-${review.id}`}
                      className="block text-xs font-semibold text-[#141312]"
                    >
                      Reply as {data.storeName}
                    </label>
                    <textarea
                      id={`reply-${review.id}`}
                      rows={3}
                      maxLength={2000}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Thank the customer or address their feedback..."
                      className="w-full rounded-lg border border-[#B8AEA7] bg-white px-3 py-2 text-sm text-[#141312] focus:border-[#141312] focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || !replyDraft.trim()}
                        onClick={() =>
                          handleUpdateReview(review.id, {
                            ownerReply: replyDraft.trim(),
                          })
                        }
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#141312] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#332E2A] disabled:opacity-50"
                      >
                        {isBusy ? "Saving..." : "Save reply"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setReplyingId(null);
                          setReplyDraft("");
                        }}
                        className="inline-flex min-h-9 items-center rounded-lg border border-[#E5E0DA] bg-white px-3 py-1.5 text-xs font-medium text-[#141312] hover:bg-[#F5F3F1]"
                      >
                        Cancel
                      </button>
                      {review.ownerReply && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleUpdateReview(review.id, { ownerReply: null })
                          }
                          className="ml-auto inline-flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#A32929] hover:bg-[#FDF2F2]"
                        >
                          Remove reply
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Cancel Reviews add-on confirmation dialog */}
      <AlertDialog
        open={confirmCancelAddonOpen}
        onOpenChange={(open) => {
          if (!open && !cancelAddonBusy) setConfirmCancelAddonOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel the Reviews add-on?</AlertDialogTitle>
            <AlertDialogDescription>
              Reviews turn off straight away; any unused time is credited. Your main store plan stays active and your saved reviews are never deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelAddonBusy}>Keep add-on</AlertDialogCancel>
            <AlertDialogAction
              disabled={cancelAddonBusy}
              onClick={(e) => {
                e.preventDefault();
                void handleCancelRedundantAddon();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {cancelAddonBusy ? "Cancelling…" : "Cancel Reviews add-on"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirmation dialog */}
      <AlertDialog
        open={Boolean(deletingReview)}
        onOpenChange={(open) => {
          if (!open) setDeletingReview(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this review?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the review by{" "}
              <span className="font-medium text-foreground">
                {deletingReview?.authorName}
              </span>
              . If you want to keep it without showing it to shoppers, choose Hide instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingReview && handleDeleteReview(deletingReview)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete review
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
