"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Globe, RefreshCw, Power, PowerOff, ExternalLink } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface WebsiteItem {
  projectId: string;
  projectName: string;
  framework: string | null;
  updatedAt: number | null;
  customDomains: Array<{ name: string; verified: boolean; redirect?: string | null }>;
  vercelSubdomain: string | null;
  isPaused: boolean;
  savedDomains: Array<{ name: string }>;
  linkedStore: {
    id: string;
    name: string;
    subdomain: string;
    public_status: string | null;
    is_disabled: boolean | null;
    billing_status: string | null;
    hosted_site_paused_at: string | null;
  } | null;
}

export default function AdminWebsitesPage() {
  const [websites, setWebsites] = useState<WebsiteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [pendingAction, setPendingAction] = useState<{
    action: "take_offline" | "bring_online";
    website: WebsiteItem;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadWebsites = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/websites", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load Vercel projects");
        setWebsites([]);
      } else {
        setWebsites(data.websites || []);
      }
    } catch {
      setError("Network error while loading websites");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWebsites();
  }, [loadWebsites]);

  async function confirmAction() {
    if (!pendingAction) return;
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/websites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: pendingAction.action,
          projectId: pendingAction.website.projectId,
          storeId: pendingAction.website.linkedStore?.id ?? null,
          reason: reason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Action failed");
      } else {
        setMessage(
          pendingAction.action === "take_offline"
            ? `Took ${pendingAction.website.projectName} offline (custom domains detached and saved).`
            : `Brought ${pendingAction.website.projectName} back online.`
        );
        setPendingAction(null);
        setReason("");
        await loadWebsites();
      }
    } catch {
      setError("Network error while updating website");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Hosted Websites</h1>
          <p className="text-muted-foreground">
            Vercel projects in team socialconnect-creators-projects and their custom domains.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadWebsites} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-md border bg-muted/50 px-4 py-3 text-sm">
          {message}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            Vercel Projects ({websites.length})
          </CardTitle>
          <CardDescription>
            Taking a standalone website offline detaches its custom domains (and saves them in audit
            logs so they can be restored). Projects and deployments are never deleted.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Vercel Project</TableHead>
                    <TableHead>Custom Domains</TableHead>
                    <TableHead>Linked Store</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {websites.map((w) => {
                    const hasCustom = w.customDomains.length > 0;
                    const canBringOnline = w.isPaused && w.savedDomains.length > 0;
                    return (
                      <TableRow key={w.projectId}>
                        <TableCell>
                          <div className="font-medium">{w.projectName}</div>
                          <div className="text-xs text-muted-foreground font-mono">
                            {w.projectId}
                          </div>
                          {w.vercelSubdomain && (
                            <a
                              href={`https://${w.vercelSubdomain}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline mt-0.5"
                            >
                              {w.vercelSubdomain}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </TableCell>
                        <TableCell>
                          {hasCustom ? (
                            <div className="flex flex-wrap gap-1.5">
                              {w.customDomains.map((d) => (
                                <Badge key={d.name} variant="outline" className="font-mono text-xs">
                                  {d.name}
                                </Badge>
                              ))}
                            </div>
                          ) : w.savedDomains.length > 0 ? (
                            <span className="text-xs text-muted-foreground">
                              Saved ({w.savedDomains.map((d) => d.name).join(", ")})
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">None</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {w.linkedStore ? (
                            <Link
                              href={`/admin/stores/${w.linkedStore.id}`}
                              className="text-sm font-medium hover:underline"
                            >
                              {w.linkedStore.name}{" "}
                              <span className="text-xs text-muted-foreground">
                                ({w.linkedStore.subdomain})
                              </span>
                            </Link>
                          ) : (
                            <span className="text-xs text-muted-foreground">Unlinked</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {w.isPaused ? (
                            <Badge variant="destructive">Offline</Badge>
                          ) : hasCustom ? (
                            <Badge className="bg-green-600 text-white">Online</Badge>
                          ) : (
                            <Badge variant="secondary">Vercel only</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {hasCustom ? (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                setPendingAction({ action: "take_offline", website: w });
                                setReason("");
                              }}
                            >
                              <PowerOff className="h-3.5 w-3.5 mr-1.5" />
                              Take offline
                            </Button>
                          ) : canBringOnline ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setPendingAction({ action: "bring_online", website: w });
                                setReason("");
                              }}
                            >
                              <Power className="h-3.5 w-3.5 mr-1.5" />
                              Bring online
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(pendingAction)} onOpenChange={(open) => !open && setPendingAction(null)}>
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {pendingAction?.action === "take_offline"
                ? `Take ${pendingAction.website.projectName} offline?`
                : `Bring ${pendingAction?.website.projectName} back online?`}
            </DialogTitle>
            <DialogDescription>
              {pendingAction?.action === "take_offline"
                ? `This will detach ${pendingAction.website.customDomains.map((d) => d.name).join(", ")} from Vercel and save them in audit logs so you can restore them later.`
                : `This will re-attach ${pendingAction?.website.savedDomains.map((d) => d.name).join(", ")} to Vercel.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label className="text-sm font-medium" htmlFor="website-action-reason">
              Reason (audit log)
            </label>
            <Input
              id="website-action-reason"
              placeholder="e.g. Unpaid invoice / client request"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingAction(null)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              variant={pendingAction?.action === "take_offline" ? "destructive" : "default"}
              onClick={confirmAction}
              disabled={submitting}
            >
              {submitting ? "Working..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
