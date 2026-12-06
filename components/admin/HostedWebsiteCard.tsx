"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Globe, Power, PowerOff, RefreshCw, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import type { EffectiveStoreState } from "@/lib/stores/storeState";

interface VercelProjectOption {
  projectId: string;
  projectName: string;
  customDomains: Array<{ name: string; verified: boolean }>;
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
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    setSelectedProjectId(hostedVercelProjectId || "none");
  }, [hostedVercelProjectId]);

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

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const linkedProject = projects.find((p) => p.projectId === hostedVercelProjectId) ?? null;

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

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Globe className="h-5 w-5" />
              Hosted Website (Standalone Vercel Project)
            </CardTitle>
            <CardDescription>
              Link a separate Vercel project to detach or restore its custom domains directly from
              admin.
            </CardDescription>
          </div>
          {hostedSitePausedAt ? (
            <Badge variant="destructive">Website Offline</Badge>
          ) : linkedProject && linkedProject.customDomains.length > 0 ? (
            <Badge className="bg-green-600 text-white">Website Online</Badge>
          ) : (
            <Badge variant="secondary">Not Linked / No Custom Domains</Badge>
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

        {customStorefrontUrl && subdomain && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs">
            <span>
              Visitors to <strong>{subdomain}.pixeocommerce.com</strong> are sent to{" "}
              <strong>{customStorefrontUrl}</strong>
            </span>
            <a
              href={`https://${subdomain}.pixeocommerce.com/?pixeo_preview=theme`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium underline underline-offset-2 hover:text-foreground"
            >
              Open built-in theme
            </a>
          </div>
        )}

        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[220px] space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Linked Vercel Project
            </label>
            <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a Vercel project" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None (unlinked)</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.projectId} value={p.projectId}>
                    {p.projectName} ({p.customDomains.length} custom domain
                    {p.customDomains.length === 1 ? "" : "s"})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={actionLoading || loadingProjects}
            onClick={() =>
              callStoreStatus(
                {
                  action: "link_hosted_project",
                  hostedVercelProjectId: selectedProjectId === "none" ? null : selectedProjectId,
                },
                "Linked Vercel project updated"
              )
            }
          >
            Save Link
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={fetchProjects}
            disabled={loadingProjects}
            title="Refresh Vercel projects"
          >
            <RefreshCw className={`h-4 w-4 ${loadingProjects ? "animate-spin" : ""}`} />
          </Button>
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
                    callStoreStatus(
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
                      callStoreStatus(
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
