"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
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
  DNS_PROVIDERS,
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
  Wrench,
} from "lucide-react";
import { toast } from "sonner";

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

const CHANGE_PLAN_URL = "https://www.pixeocommerce.com/dashboard?tab=billing";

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
  const [setupMode, setSetupMode] = useState<"self" | "concierge">("self");
  const [domainInput, setDomainInput] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkResults, setCheckResults] = useState<
    Record<string, { status: "live" | "ssl_pending" | "dns_pending" | "error"; message: string }>
  >({});
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  // Concierge state
  const [conciergeDomain, setConciergeDomain] = useState("");
  const [conciergeProvider, setConciergeProvider] = useState("GoDaddy");
  const [conciergePref, setConciergePref] = useState<"guided_call" | "delegate">("guided_call");
  const [ownershipConfirmed, setOwnershipConfirmed] = useState(false);
  const [conciergeSubmitting, setConciergeSubmitting] = useState(false);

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
        .eq("owner_id", user.id)
        .limit(1)
        .single();

      if (!storeData) {
        setLoading(false);
        return;
      }

      setStore(storeData as Store);
      await loadDomains(storeData.id);
      setLoading(false);
    }
    init();
  }, [supabase, loadDomains]);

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
        body: JSON.stringify({ subdomain: subdomainValue }),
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

  async function handleConciergeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!store) return;
    setConciergeSubmitting(true);
    try {
      const res = await fetch("/api/dashboard/domains/concierge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store.id,
          domain: conciergeDomain.trim(),
          provider: conciergeProvider,
          contactPreference: conciergePref,
          ownershipConfirmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to submit setup request");
        return;
      }
      setConciergeDomain("");
      setOwnershipConfirmed(false);
      toast.success("Setup request sent! We've opened a thread in Project Messages.");
      await loadDomains(store.id);
    } catch {
      toast.error("Network error");
    } finally {
      setConciergeSubmitting(false);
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

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Domain Management</h1>
        <p className="text-muted-foreground">
          Manage your store&apos;s subdomain and connect a custom domain
        </p>
      </div>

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
                    placeholder="my-store"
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
                Serve your store on your own domain (e.g. www.yourbrand.com)
              </CardDescription>
            </div>
            {liveDomain && (
              <Badge className="bg-green-600 text-white">Live</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <DomainOverview
            onRequestSetup={customDomainAllowed && primaryDomains.length === 0 ? () => setSetupMode("concierge") : undefined}
            helpHref={customDomainAllowed && primaryDomains.length > 0 ? "/dashboard/messages" : undefined}
          />
          <DomainBuyingNote />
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
                <Link href={CHANGE_PLAN_URL}>Upgrade</Link>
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
                            {d.requested_via === "concierge" && (
                              <Badge variant="outline">Concierge</Badge>
                            )}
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

              {/* Connect / Concierge chooser when no primary domain is configured yet */}
              {primaryDomains.length === 0 && (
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
                      onClick={() => setSetupMode("concierge")}
                      className={`text-left rounded-lg border p-4 transition-colors ${
                        setupMode === "concierge"
                          ? "border-primary bg-primary/5"
                          : "hover:border-primary/40"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        <Wrench className="h-4 w-4" />
                        Have Pixeo set it up (included)
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Our team guides you on a call or via delegate access.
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
                    <form onSubmit={handleConciergeSubmit} className="space-y-4 rounded-lg border p-4">
                      <div className="rounded bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs font-medium">
                        Never send us your password. We only use a guided call or official
                        delegate/collaborator access.
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="concierge-domain">Domain</Label>
                          <Input
                            id="concierge-domain"
                            placeholder="www.yourbrand.com"
                            value={conciergeDomain}
                            onChange={(e) => setConciergeDomain(e.target.value)}
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="concierge-provider">Domain Provider</Label>
                          <select
                            id="concierge-provider"
                            value={conciergeProvider}
                            onChange={(e) => setConciergeProvider(e.target.value)}
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                          >
                            {DNS_PROVIDERS.map(({ label }) => <option key={label}>{label}</option>)}
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="concierge-pref">Preferred Setup Method</Label>
                        <select
                          id="concierge-pref"
                          value={conciergePref}
                          onChange={(e) =>
                            setConciergePref(e.target.value as "guided_call" | "delegate")
                          }
                          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                        >
                          <option value="guided_call">Guided call / screen-share</option>
                          <option value="delegate">Add Pixeo as delegate / collaborator</option>
                        </select>
                      </div>

                      <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ownershipConfirmed}
                          onChange={(e) => setOwnershipConfirmed(e.target.checked)}
                          className="mt-0.5"
                          required
                        />
                        <span>
                          I own this domain and it&apos;s okay for Pixeo to add the records needed
                          for my store. Pixeo won&apos;t change my email settings.
                        </span>
                      </label>

                      <Button type="submit" disabled={conciergeSubmitting || !ownershipConfirmed}>
                        {conciergeSubmitting ? "Submitting..." : "Request Free Setup"}
                      </Button>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
          <DomainTroubleshooting />
        </CardContent>
      </Card>
    </div>
  );
}
