"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Globe,
  Link2Off,
  Power,
  PowerOff,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { pickVercelProductionDomain } from "@/lib/admin/headlessLink";
import type { EffectiveStoreState } from "@/lib/stores/storeState";

interface VercelProjectOption {
  projectId: string;
  projectName: string;
  customDomains: Array<{ name: string; verified: boolean; redirect?: string | null }>;
  isPaused: boolean;
  savedDomains: Array<{ name: string }>;
}

interface HostedWebsiteCardProps {
  storeId: string;
  subdomain?: string | null;
  customStorefrontUrl?: string | null;
  hostedVercelProjectId?: string | null;
  hostedSitePausedAt?: string | null;
  effectiveState: EffectiveStoreState;
  onUpdated?: () => void | Promise<void>;
}

export function HostedWebsiteCard({
  storeId,
  subdomain,
  customStorefrontUrl,
  hostedVercelProjectId,
  hostedSitePausedAt,
  effectiveState,
  onUpdated,
}: HostedWebsiteCardProps) {
  const [projects, setProjects] = useState<VercelProjectOption[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState(hostedVercelProjectId || "none");
  const [addressInput, setAddressInput] = useState(customStorefrontUrl || "");
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [testingReachability, setTestingReachability] = useState(false);
  const [reachabilityState, setReachabilityState] = useState<
    "idle" | "reachable" | "unreachable"
  >("idle");
  const [reachabilityError, setReachabilityError] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  useEffect(() => {
    setSelectedProjectId(hostedVercelProjectId || "none");
  }, [hostedVercelProjectId]);

  useEffect(() => {
    setAddressInput(customStorefrontUrl || "");
  }, [customStorefrontUrl]);

  const fetchProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const res = await fetch("/api/admin/websites", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setProjects(data.websites || []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  const runReachabilityCheck = useCallback(
    async (showToast = false) => {
      if (!customStorefrontUrl) {
        setReachabilityState("idle");
        setReachabilityError(null);
        return;
      }
      setTestingReachability(true);
      try {
        const res = await fetch(`/api/admin/stores/${storeId}/headless`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: customStorefrontUrl }),
        });
        const data = await res.json();
        if (res.ok && data.reachable) {
          setReachabilityState("reachable");
          setReachabilityError(null);
          if (showToast) toast.success("Storefront is reachable");
        } else {
          setReachabilityState("unreachable");
          setReachabilityError(data.error || "Site is not reachable");
          if (showToast) toast.error(data.error || "Site is not reachable");
        }
      } catch {
        setReachabilityState("unreachable");
        setReachabilityError("Could not verify reachability");
        if (showToast) toast.error("Could not verify reachability");
      } finally {
        setTestingReachability(false);
      }
    },
    [customStorefrontUrl, storeId]
  );

  useEffect(() => {
    void fetchProjects();
  }, [fetchProjects]);

  useEffect(() => {
    void runReachabilityCheck(false);
  }, [runReachabilityCheck]);

  const linkedProject = projects.find((p) => p.projectId === hostedVercelProjectId) ?? null;

  function handleProjectSelect(value: string) {
    setSelectedProjectId(value);
    if (value === "none") return;
    const picked = projects.find((p) => p.projectId === value);
    const domainUrl = picked ? pickVercelProductionDomain(picked.customDomains) : "";
    if (domainUrl) {
      setAddressInput(domainUrl);
    }
  }

  async function handleSaveHeadless() {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/stores/${storeId}/headless`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: addressInput,
          projectId: selectedProjectId === "none" ? null : selectedProjectId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save storefront link");
      toast.success("Headless storefront linked");
      setReachabilityState("reachable");
      setReachabilityError(null);
      await Promise.all([fetchProjects(), onUpdated?.()]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save storefront link");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleUnlinkHeadless() {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/stores/${storeId}/headless`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unlink: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to unlink storefront");
      toast.success("Headless storefront unlinked");
      setSelectedProjectId("none");
      setAddressInput("");
      setReachabilityState("idle");
      setReachabilityError(null);
      await Promise.all([fetchProjects(), onUpdated?.()]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to unlink storefront");
    } finally {
      setActionLoading(false);
    }
  }

  async function callStoreStatus(payload: Record<string, unknown>, successMsg: string) {
    setActionLoading(true);
    try {
      const res = await fetch("/api/admin/store-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      toast.success(successMsg);
      setReason("");
      await Promise.all([fetchProjects(), onUpdated?.()]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setActionLoading(false);
    }
  }

  const headlessBlocked =
    effectiveState === "disabled" ||
    effectiveState === "suspended_unpaid" ||
    effectiveState === "trashed" ||
    effectiveState === "paused_full";

  const isLinked = Boolean(customStorefrontUrl);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Globe className="h-5 w-5" />
              Storefront
            </CardTitle>
            <CardDescription>
              Connect a standalone Vercel project and live storefront address for this store.
            </CardDescription>
          </div>
          {hostedSitePausedAt ? (
            <Badge variant="destructive">Website Offline (Redirect Paused)</Badge>
          ) : isLinked && reachabilityState === "unreachable" ? (
            <Badge variant="destructive">Unreachable</Badge>
          ) : isLinked ? (
            <Badge className="bg-green-600 text-white">Linked</Badge>
          ) : (
            <Badge variant="secondary">Not Linked</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            Headless API status:{" "}
            <strong>
              {headlessBlocked
                ? `Blocked (${effectiveState}) — products and checkout automatically reject requests.`
                : "Active — storefront APIs are serving normally."}
            </strong>
          </span>
        </div>

        {!isLinked ? (
          <div className="rounded-md border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
            Not linked: the subdomain shows the built-in theme
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs">
              <span>
                {hostedSitePausedAt ? (
                  <>
                    Paused while offline: <strong>{subdomain}.pixeocommerce.com</strong> shows
                    the built-in theme instead of forwarding to{" "}
                    <strong>{customStorefrontUrl}</strong>
                  </>
                ) : (
                  <>
                    Linked: visitors to <strong>{subdomain}.pixeocommerce.com</strong> are sent
                    to <strong>{customStorefrontUrl}</strong>
                  </>
                )}
              </span>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs"
                  disabled={testingReachability}
                  onClick={() => void runReachabilityCheck(true)}
                >
                  {testingReachability ? "Testing..." : "Test"}
                </Button>
                {subdomain && (
                  <a
                    href={`https://${subdomain}.pixeocommerce.com/?pixeo_preview=theme`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium underline underline-offset-2 hover:text-foreground"
                  >
                    Open built-in theme
                  </a>
                )}
              </div>
            </div>

            {reachabilityState === "unreachable" && (
              <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Warning: link saved but the site isn&apos;t reachable
                  {reachabilityError ? ` (${reachabilityError})` : ""}.
                </span>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] items-end">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Vercel project
            </label>
            <Select value={selectedProjectId} onValueChange={handleProjectSelect}>
              <SelectTrigger>
                <SelectValue placeholder="Select a Vercel project" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None (manual URL)</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.projectId} value={p.projectId}>
                    {p.projectName} ({p.customDomains.length} custom domain
                    {p.customDomains.length === 1 ? "" : "s"})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Live address
            </label>
            <Input
              placeholder="https://shop.yourdomain.com"
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              disabled={actionLoading || !addressInput.trim()}
              onClick={() => void handleSaveHeadless()}
            >
              Save
            </Button>
            {(isLinked || hostedVercelProjectId) && (
              <Button
                size="sm"
                variant="outline"
                disabled={actionLoading}
                onClick={() => void handleUnlinkHeadless()}
              >
                <Link2Off className="h-3.5 w-3.5 mr-1.5" />
                Unlink
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void fetchProjects()}
              disabled={loadingProjects}
              title="Refresh Vercel projects"
            >
              <RefreshCw className={`h-4 w-4 ${loadingProjects ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {linkedProject && (
          <div className="rounded-md border p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-medium">
                {linkedProject.projectName}{" "}
                <span className="text-xs font-mono text-muted-foreground">
                  ({linkedProject.projectId})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {linkedProject.customDomains.length > 0 ? (
                  linkedProject.customDomains.map((d) => (
                    <Badge key={d.name} variant="outline" className="font-mono text-xs">
                      {d.name}
                    </Badge>
                  ))
                ) : linkedProject.savedDomains.length > 0 ? (
                  <span className="text-xs text-muted-foreground">
                    Detached (saved: {linkedProject.savedDomains.map((d) => d.name).join(", ")})
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">No custom domains</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="flex-1 min-w-[200px]"
                placeholder="Reason for taking offline / restoring (audit log)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              {linkedProject.customDomains.length > 0 && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={actionLoading}
                  onClick={() =>
                    void callStoreStatus(
                      { action: "take_website_offline", notes: reason.trim() || undefined },
                      "Website taken offline (domains detached)"
                    )
                  }
                >
                  <PowerOff className="h-3.5 w-3.5 mr-1.5" />
                  Take website offline
                </Button>
              )}
              {(hostedSitePausedAt || linkedProject.isPaused) &&
                linkedProject.savedDomains.length > 0 && (
                  <Button
                    size="sm"
                    variant="default"
                    disabled={actionLoading}
                    onClick={() =>
                      void callStoreStatus(
                        { action: "bring_website_online", notes: reason.trim() || undefined },
                        "Website brought back online"
                      )
                    }
                  >
                    <Power className="h-3.5 w-3.5 mr-1.5" />
                    Bring website back online
                  </Button>
                )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
