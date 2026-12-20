"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useCallback, useEffect, useMemo, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { DomainPurchase } from "@/components/dashboard/DomainPurchase";
import { StallDomainBuyCard, type DomainLane, type DomainOrderStatus } from "@/components/stalls/StallDomainBuyCard";
import "@/components/stalls/stall-dashboard.css";
import { DOMAIN_PRICE_GBP, type DomainOffer } from "@/lib/domains/purchase";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Store } from "@/types/database";
import type { DnsRecordHint } from "@/lib/domains/records";
import { describeDomainError, DOMAIN_STATUSES, getDomainStatus } from "@/lib/domains/guideStatus";
import {
  DomainBuyingNote,
  DomainOverview,
  DomainProviderGuide,
  DomainTroubleshooting,
} from "@/components/dashboard/DomainGuide";
import {
  Globe,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Trash2,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { accountBillingUrl } from "@/lib/billing/storePlanOffers";

interface StoreDomainRow {
  id: string;
  store_id: string;
  domain: string;
  is_primary: boolean;
  verification_status: "pending" | "verifying" | "verified" | "failed" | "removed";
  ssl_status: "pending" | "active" | "failed";
  requested_via?: "self" | "concierge" | "admin";
  dns_records?: DnsRecordHint[] | null;
  redirect_target?: string | null;
  last_error?: string | null;
  last_checked_at?: string | null;
}


function DomainStatus({ domain }: { domain: StoreDomainRow }) {
  const status = getDomainStatus(domain);
  const { label, description } = DOMAIN_STATUSES[status];
  const error = describeDomainError(domain.last_error);
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
      <Badge variant={status === "error" ? "destructive" : status === "live" ? "default" : "secondary"}>
        {label}
      </Badge>
      <span className="min-w-0 break-words text-muted-foreground">{error || description}</span>
      {status === "error" && <a className="font-medium underline underline-offset-4" href="#domain-troubleshooting">What to try</a>}
    </div>
  );
}

export default function DomainPage() {
  const w = useSiteWords();
  const supabase = createClient();
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);

  // Subdomain editing
  const [editingSubdomain, setEditingSubdomain] = useState(false);
  const [subdomainValue, setSubdomainValue] = useState("");
  const [subdomainError, setSubdomainError] = useState("");
  const [subdomainSaving, setSubdomainSaving] = useState(false);
  const [subdomainAvailable, setSubdomainAvailable] = useState<boolean | null>(null);

  // Custom domains state
  const [domains, setDomains] = useState<StoreDomainRow[]>([]);
  const [customDomainAllowed, setCustomDomainAllowed] = useState(false);
  const [setupMode, setSetupMode] = useState<"self" | "buy">("self");
  const [domainInput, setDomainInput] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkResults, setCheckResults] = useState<
    Record<string, { status: "live" | "ssl_pending" | "dns_pending" | "error"; message: string }>
  >({});
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  // Buying a domain from us. null until loaded (or when this viewer can't buy).
  const [offer, setOffer] = useState<DomainOffer | null>(null);
  const [justPaid, setJustPaid] = useState(false);
  const [paymentDelayed, setPaymentDelayed] = useState(false);

  // New self-serve manual-fulfilment domain buying state (all lanes).
  const [domainBuy, setDomainBuy] = useState<{
    lane: DomainLane;
    allowed: boolean;
    message?: string;
    upgradeUrl?: string;
    purchaseAvailable: boolean;
    orders: DomainOrderStatus[];
  } | null>(null);

  const loadDomainBuy = useCallback(async (storeId: string) => {
    try {
      const res = await fetch(
        `/api/dashboard/stores/${encodeURIComponent(storeId)}/stall-domains`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      setDomainBuy({
        lane:
          data.lane === "website" || data.lane === "stall" || data.lane === "store"
            ? data.lane
            : "store",
        allowed: Boolean(data.allowed),
        message: typeof data.message === "string" ? data.message : undefined,
        upgradeUrl: typeof data.upgradeUrl === "string" ? data.upgradeUrl : undefined,
        purchaseAvailable: Boolean(data.purchaseAvailable),
        orders: Array.isArray(data.orders) ? (data.orders as DomainOrderStatus[]) : [],
      });
    } catch {
      // leave hidden on network failure
    }
  }, []);

  const loadOffer = useCallback(async (storeId: string) => {
    try {
      const res = await fetch(`/api/dashboard/domains/purchase?storeId=${encodeURIComponent(storeId)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setOffer(data.offer ?? null);
    } catch {
      // the self-setup flow still works without it
    }
  }, []);

  const loadDomains = useCallback(async (storeId: string) => {
    try {
      const res = await fetch(`/api/dashboard/domains?storeId=${encodeURIComponent(storeId)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setDomains(Array.isArray(data.domains) ? data.domains : []);
      setCustomDomainAllowed(Boolean(data.customDomainAllowed));
    } catch {
      // ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: storeData } = await supabase
        .from("stores")
        .select("*")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (!storeData) {
        setLoading(false);
        return;
      }

      setStore(storeData as Store);
      await Promise.all([
        loadDomains(storeData.id),
        loadOffer(storeData.id),
        loadDomainBuy(storeData.id),
      ]);
      setLoading(false);

      // Returning from Stripe checkout.
      const outcome = new URLSearchParams(window.location.search).get("domain_purchase");
      if (outcome) {
        window.history.replaceState(null, "", window.location.pathname);
        if (outcome === "success") setJustPaid(true);
        else setSetupMode("buy");
      }
    }
    init();
  }, [supabase, loadDomains, loadOffer, loadDomainBuy]);

  // The payment is recorded by a Stripe webhook, which can land a few seconds after the redirect.
  const awaitingPaymentRecord = justPaid && offer?.state !== "requested" && offer?.state !== "awaiting_name";

  useEffect(() => {
    if (!store?.id || !awaitingPaymentRecord) return;
    const timer = setInterval(() => loadOffer(store.id), 4000);
    const giveUp = setTimeout(() => {
      clearInterval(timer);
      setPaymentDelayed(true);
    }, 120000);
    return () => {
      clearInterval(timer);
      clearTimeout(giveUp);
    };
  }, [store?.id, awaitingPaymentRecord, loadOffer]);

  const hasPendingDomain = useMemo(
    () =>
      domains.some(
        (d) =>
          d.verification_status === "pending" ||
          d.verification_status === "verifying" ||
          (d.verification_status === "verified" && d.ssl_status === "pending")
      ),
    [domains]
  );

  useEffect(() => {
    if (!store?.id || !hasPendingDomain) return;
    const timer = setInterval(() => loadDomains(store.id), 15000);
    return () => clearInterval(timer);
  }, [store?.id, hasPendingDomain, loadDomains]);

  async function checkSubdomainAvailability(value: string) {
    if (value.length < 3) {
      setSubdomainAvailable(null);
      return;
    }
    try {
      const res = await fetch(
        `/api/subdomain/validate?subdomain=${encodeURIComponent(value)}&excludeStoreId=${store?.id || ""}`
      );
      const data = await res.json();
      setSubdomainAvailable(data.available);
      if (data.error) setSubdomainError(data.error);
      else setSubdomainError("");
    } catch {
      setSubdomainAvailable(null);
    }
  }

  async function handleSubdomainSave() {
    if (!store) return;
    setSubdomainError("");
    setSubdomainSaving(true);
    try {
      const res = await fetch("/api/dashboard/store/subdomain", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subdomain: subdomainValue, storeId: store.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubdomainError(data.error || "Failed to update");
        return;
      }
      setEditingSubdomain(false);
      setSubdomainAvailable(null);
      const { data: storeData } = await supabase
        .from("stores")
        .select("*")
        .eq("id", store.id)
        .single();
      if (storeData) setStore(storeData as Store);
    } catch {
      setSubdomainError("Network error");
    } finally {
      setSubdomainSaving(false);
    }
  }

  async function handleConnectDomain(e: React.FormEvent) {
    e.preventDefault();
    if (!store || !domainInput.trim()) return;
    setConnecting(true);
    try {
      const res = await fetch("/api/dashboard/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: store.id, domain: domainInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not connect domain");
        return;
      }
      setDomainInput("");
      toast.success("Domain added. Use the DNS instructions for your address.");
      await loadDomains(store.id);
    } catch {
      toast.error("Network error while connecting domain");
    } finally {
      setConnecting(false);
    }
  }

  async function handleCheckDomain(domainId: string) {
    if (!store) return;
    setCheckingId(domainId);
    try {
      const res = await fetch(`/api/dashboard/domains/${domainId}/check`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = describeDomainError(data.error) || "We couldn’t check this address. Try again shortly.";
        toast.error(errMsg);
        setCheckResults((prev) => ({
          ...prev,
          [domainId]: { status: "error", message: errMsg },
        }));
      } else if (data.domain?.verification_status === "verified" && data.domain?.ssl_status === "active") {
        const msg = `${data.domain.domain} is live!`;
        toast.success(msg);
        setCheckResults((prev) => ({
          ...prev,
          [domainId]: { status: "live", message: msg },
        }));
      } else if (data.domain?.verification_status === "verified") {
        const msg = `DNS verified for ${data.domain.domain} — SSL certificate is provisioning.`;
        toast.info(msg);
        setCheckResults((prev) => ({
          ...prev,
          [domainId]: { status: "ssl_pending", message: msg },
        }));
      } else {
        const records = Array.isArray(data.domain?.dns_records)
          ? (data.domain.dns_records as DnsRecordHint[])
          : [];
        const recordSummary = records
          .map((r) => `${r.type} (${r.host} → ${r.value})`)
          .join(", ");
        const msg = recordSummary
          ? `Still waiting for DNS. Required records: ${recordSummary}.`
          : data.domain?.last_error || "DNS checked — still propagating. Try again shortly.";
        toast.info(msg);
        setCheckResults((prev) => ({
          ...prev,
          [domainId]: { status: "dns_pending", message: msg },
        }));
      }
      await loadDomains(store.id);
    } catch {
      toast.error("Network error");
      setCheckResults((prev) => ({
        ...prev,
        [domainId]: { status: "error", message: "Network error while checking domain." },
      }));
    } finally {
      setCheckingId(null);
    }
  }

  async function handleSetPrimary(domainId: string) {
    if (!store) return;
    try {
      const res = await fetch(`/api/dashboard/domains/${domainId}/primary`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not set primary domain");
        return;
      }
      toast.success("Primary domain updated.");
      await loadDomains(store.id);
    } catch {
      toast.error("Network error");
    }
  }

  async function handleRemoveDomain(domainId: string) {
    if (!store) return;
    setRemovingId(domainId);
    try {
      const res = await fetch(`/api/dashboard/domains/${domainId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not remove domain");
        return;
      }
      setConfirmRemoveId(null);
      toast.success("Domain removed.");
      await loadDomains(store.id);
    } catch {
      toast.error("Network error");
    } finally {
      setRemovingId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="mb-2 h-9 w-48" />
          <Skeleton className="h-5 w-72" />
        </div>
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  const primaryDomains = domains.filter((d) => !d.redirect_target);
  const recordGroups = domains.map((domain) => ({
    name: domain.domain,
    records: domain.dns_records || [],
  }));
  const liveDomain = domains.find(
    (d) => d.is_primary && d.verification_status === "verified" && d.ssl_status === "active"
  );
  const showChooser = customDomainAllowed && primaryDomains.length === 0;
  const canBuy =
    showChooser && (offer?.state === "buy" || offer?.state === "included" || offer?.state === "check_plan");
  // Money already taken: always show where that stands, whatever else is on the page.
  const paidPending =
    offer?.state === "awaiting_name" || (offer?.state === "requested" && primaryDomains.length === 0);

  // Never fall back to the buy form after a payment, even if the record is late.
  const purchasePanel = awaitingPaymentRecord && paymentDelayed ? (
    <div role="status" className="flex items-start gap-3 rounded-lg border p-4">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
      <p className="text-sm">
        Your payment went through but your request is not showing yet. Please don&apos;t pay again.{" "}
        <Link href="/dashboard/messages" className="font-medium underline underline-offset-4">
          Message us
        </Link>{" "}
        and we will sort it out.
      </p>
    </div>
  ) : awaitingPaymentRecord ? (
    <div role="status" className="flex items-start gap-3 rounded-lg border p-4">
      <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-muted-foreground" />
      <p className="text-sm">Payment received. We are saving your domain request, which can take a minute.</p>
    </div>
  ) : offer && store ? (
    <DomainPurchase
      storeId={store.id}
      offer={offer}
      billingUrl={accountBillingUrl(store?.id)}
      onSent={() => loadOffer(store.id)}
    />
  ) : null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Domain Management</h1>
        <p className="text-muted-foreground">
          Manage your {w.site}&apos;s subdomain and connect a custom domain
        </p>
      </div>

      {/* Back from paying: the confirmation goes first, where it can't be missed. */}
      {justPaid && <div className="rounded-lg bg-card shadow-sm">{purchasePanel}</div>}

      {/* Current Subdomain */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            Your Subdomain
          </CardTitle>
          <CardDescription>
            Your free subdomain provided by Pixeocommerce
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-4">
            <Globe className="h-5 w-5 text-primary" />
            <div>
              <p className="break-all font-mono text-sm font-semibold">
                {store?.subdomain}.pixeocommerce.com
              </p>
              <p className="text-xs text-muted-foreground">
                This subdomain is always active and cannot be removed
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => window.open(`/store/${store?.subdomain}`, "_blank")}
            >
              <ExternalLink className="h-4 w-4" />
            </Button>
          </div>

          {editingSubdomain ? (
            <div className="space-y-3 rounded-lg border p-4">
              <Label htmlFor="subdomain-input">Change Subdomain</Label>
              <div className="flex items-center gap-2">
                <div className="flex min-w-0 flex-1 items-center rounded-md border">
                  <Input
                    id="subdomain-input"
                    value={subdomainValue}
                    onChange={(e) => {
                      const val = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
                      setSubdomainValue(val);
                      setSubdomainError("");
                      setSubdomainAvailable(null);
                    }}
                    onBlur={() => checkSubdomainAvailability(subdomainValue)}
                    className="border-0"
                    placeholder={`my-${w.site}`}
                  />
                  <span className="shrink-0 pr-3 text-sm text-muted-foreground">
                    .pixeocommerce.com
                  </span>
                </div>
              </div>
              {subdomainAvailable !== null && (
                <div className="flex items-center gap-1.5">
                  {subdomainAvailable ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                      <span className="text-xs text-green-600">Available</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-3.5 w-3.5 text-destructive" />
                      <span className="text-xs text-destructive">
                        {subdomainError || "Not available"}
                      </span>
                    </>
                  )}
                </div>
              )}
              {subdomainError && subdomainAvailable === null && (
                <p className="text-xs text-destructive">{subdomainError}</p>
              )}
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={handleSubdomainSave}
                  disabled={subdomainSaving || subdomainAvailable === false}
                >
                  {subdomainSaving ? "Saving..." : "Save"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingSubdomain(false);
                    setSubdomainError("");
                    setSubdomainAvailable(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSubdomainValue(store?.subdomain || "");
                setEditingSubdomain(true);
              }}
            >
              Change Subdomain
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Custom Domain Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5" />
                Custom Domain
              </CardTitle>
              <CardDescription>
                Serve your {w.site} on your own domain (e.g. www.yourbrand.com)
              </CardDescription>
            </div>
            {liveDomain && (
              <Badge className="bg-green-600 text-white">Live</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <DomainOverview
            onBuyDomain={canBuy ? () => setSetupMode("buy") : undefined}
            helpHref={customDomainAllowed && primaryDomains.length > 0 ? "/dashboard/messages" : undefined}
          />
          <DomainBuyingNote />
          {(paidPending || awaitingPaymentRecord) && !showChooser && !justPaid && purchasePanel}
          {!customDomainAllowed && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border bg-muted/40 p-5">
              <div className="flex items-start gap-3">
                <Lock className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium text-sm">
                    Custom domains are included on Starter and above
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Open Billing in your client dashboard and choose Change plan.
                  </p>
                </div>
              </div>
              <Button asChild size="sm" className="shrink-0">
                <Link href={accountBillingUrl(store?.id)}>Upgrade</Link>
              </Button>
            </div>
          )}
          <DomainProviderGuide groups={recordGroups} />
          {customDomainAllowed && (
            <>
              {/* Existing domains list */}
              {primaryDomains.length > 0 && (
                <div className="space-y-4">
                  {primaryDomains.map((d) => {
                    const aliases = domains.filter((domain) => domain.redirect_target === d.domain);
                    return (
                      <div key={d.id} className="rounded-lg border p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                            <Globe className="h-4 w-4 shrink-0 text-primary" />
                            <span className="min-w-0 break-all font-mono text-sm font-semibold">{d.domain}</span>
                            {d.is_primary && <Badge>Main</Badge>}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {!(
                              d.verification_status === "verified" && d.ssl_status === "active"
                            ) && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={checkingId === d.id}
                                onClick={() => handleCheckDomain(d.id)}
                              >
                                <RefreshCw
                                  className={`h-3.5 w-3.5 mr-1.5 ${
                                    checkingId === d.id ? "animate-spin" : ""
                                  }`}
                                />
                                {checkingId === d.id ? "Checking..." : "Check now"}
                              </Button>
                            )}

                            {!d.is_primary &&
                              d.verification_status === "verified" &&
                              d.ssl_status === "active" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleSetPrimary(d.id)}
                                >
                                  Make main
                                </Button>
                              )}

                            {confirmRemoveId === d.id ? (
                              <div className="flex items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={removingId === d.id}
                                  onClick={() => handleRemoveDomain(d.id)}
                                >
                                  {removingId === d.id ? "Removing..." : "Confirm Remove"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setConfirmRemoveId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setConfirmRemoveId(d.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>

                        {confirmRemoveId === d.id && d.is_primary && (
                          <p className="break-words text-xs text-destructive bg-destructive/10 rounded p-2.5">
                            Warning: removing your main domain will immediately switch visitors back
                            to {store?.subdomain}.pixeocommerce.com.
                          </p>
                        )}

                        <DomainStatus domain={d} />
                        {aliases.map((alias) => (
                          <div key={alias.id} className="space-y-2 border-t pt-3">
                            <p className="break-all text-xs text-muted-foreground"><strong>{alias.domain}</strong> forwards to <strong>{d.domain}</strong></p>
                            <DomainStatus domain={alias} />
                          </div>
                        ))}

                        {checkResults[d.id] && (
                          <p
                            className={`text-xs ${
                              checkResults[d.id].status === "live"
                                ? "text-green-600 dark:text-green-400"
                                : checkResults[d.id].status === "error"
                                  ? "text-destructive"
                                  : "text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {checkResults[d.id].message}
                            {checkResults[d.id].status === "error" && getDomainStatus(d) !== "error" && (
                              <> <a className="font-medium underline underline-offset-4" href="#domain-troubleshooting">What to try</a></>
                            )}
                          </p>
                        )}
                      </div>
                    );
                  })}

                </div>
              )}

              {/* Connect it yourself, or get one from us, while no domain is set up */}
              {showChooser && !justPaid && (
                <div id="domain-setup" className="scroll-mt-24 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSetupMode("self")}
                      className={`text-left rounded-lg border p-4 transition-colors ${
                        setupMode === "self"
                          ? "border-primary bg-primary/5"
                          : "hover:border-primary/40"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        <Globe className="h-4 w-4" />
                        Connect it myself
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Enter your domain and follow step-by-step DNS instructions.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSetupMode("buy")}
                      className={`text-left rounded-lg border p-4 transition-colors ${
                        setupMode === "buy"
                          ? "border-primary bg-primary/5"
                          : "hover:border-primary/40"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        <ShoppingBag className="h-4 w-4 shrink-0" />
                        {offer?.state === "included"
                          ? "Get a domain from us, free with your yearly plan"
                          : offer?.state === "check_plan"
                            ? "Get a domain from us"
                            : `Get a domain from us, £${DOMAIN_PRICE_GBP} for the first year`}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        We register it and connect it for you.
                      </p>
                    </button>
                  </div>

                  {setupMode === "self" ? (
                    <form onSubmit={handleConnectDomain} className="space-y-3 rounded-lg border p-4">
                      <Label htmlFor="custom-domain-input">Your Domain</Label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input
                          id="custom-domain-input"
                          placeholder="yourbrand.com"
                          value={domainInput}
                          onChange={(e) => setDomainInput(e.target.value)}
                          required
                        />
                        <Button type="submit" disabled={connecting}>
                          {connecting ? "Connecting..." : "Connect Domain"}
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Your main address will be <strong>www.yourbrand.com</strong> and the bare
                        domain will redirect to it automatically.
                      </p>
                    </form>
                  ) : (
                    purchasePanel ?? (
                      <p className="rounded-lg border p-4 text-sm text-muted-foreground">
                        We couldn&apos;t load this option. Refresh the page to try again.
                      </p>
                    )
                  )}
                </div>
              )}

              {store &&
                !paidPending &&
                !justPaid &&
                domainBuy?.purchaseAvailable &&
                (domainBuy.allowed ? (
                  <StallDomainBuyCard
                    baseUrl={`/api/dashboard/stores/${store.id}/stall-domains`}
                    lane={domainBuy.lane}
                    purchaseAvailable={domainBuy.purchaseAvailable}
                    orders={domainBuy.orders}
                    onFocusConnect={(prefill) => {
                      setSetupMode("self");
                      if (prefill) setDomainInput(prefill);
                      requestAnimationFrame(() => {
                        const el = document.getElementById("custom-domain-input");
                        el?.focus();
                        el?.scrollIntoView({ behavior: "smooth", block: "center" });
                      });
                    }}
                    onChanged={() =>
                      Promise.all([loadDomains(store.id), loadDomainBuy(store.id)]).then(() => {})
                    }
                  />
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border bg-muted/40 p-5">
                    <div className="flex items-start gap-3">
                      <Lock className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium text-sm">Buy a new domain</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {domainBuy.message ||
                            "Upgrade your plan to buy and connect a custom domain."}
                        </p>
                      </div>
                    </div>
                    <Button asChild size="sm" className="shrink-0">
                      <Link href={domainBuy.upgradeUrl || "/dashboard/billing"}>Upgrade</Link>
                    </Button>
                  </div>
                ))}
            </>
          )}
          <DomainTroubleshooting />
        </CardContent>
      </Card>
    </div>
  );
}
