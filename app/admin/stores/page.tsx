"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { AdminEditStoreButton } from "@/components/admin/AdminEditStoreButton";
import {
  SITE_TYPE_FILTERS,
  SITE_TYPE_LABELS,
  customHostedRows,
  parseSiteTypeFilter,
  type CustomHostedRow,
  type SiteType,
  type SiteTypeFilter,
} from "@/lib/admin/sitesList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StoreStatusBadge } from "@/components/admin/StoreStatusBadge";
import type { StoreStatus } from "@/types/database";
import { Search, ChevronLeft, ChevronRight, ExternalLink, MoreHorizontal, Palette, FileText, MessageSquare, Globe, Ban, CheckCircle2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getEffectiveState } from "@/lib/stores/storeState";
import { toast } from "sonner";

const HOSTED_CACHE_KEY = "pc_admin_hosted_sites_v1";
const HOSTED_CACHE_MS = 5 * 60 * 1000;

interface StoreRow {
  id: string;
  type: Exclude<SiteType, "custom">;
  name: string;
  subdomain: string;
  status: StoreStatus;
  access_mode: "public" | "password" | null;
  public_status?: string | null;
  is_disabled?: boolean | null;
  billing_status?: string | null;
  grace_ends_at?: string | null;
  created_at: string;
  owner?: { email: string; full_name: string | null; subscription_plan?: string | null } | null;
  billing?: { plan_name: string | null; subscription_plan: string | null } | null;
  domainStatus?: { domain: string; verification_status: string; ssl_status: string } | null;
}

const PAGE_SIZE = 15;

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "All Statuses" },
  { value: "draft", label: "Draft" },
  { value: "vision_submitted", label: "Vision Submitted" },
  { value: "building", label: "Building" },
  { value: "review_ready", label: "Review Ready" },
  { value: "live", label: "Live" },
  { value: "maintenance", label: "Maintenance" },
  { value: "disabled", label: "Disabled" },
];

export default function AdminStoresPage() {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [toggleTarget, setToggleTarget] = useState<{
    store: StoreRow;
    action: "disable" | "enable";
  } | null>(null);
  const [disableReason, setDisableReason] = useState("admin");
  const [disableNote, setDisableNote] = useState("");
  const [toggling, setToggling] = useState(false);
  const [typeFilter, setTypeFilter] = useState<SiteTypeFilter>("all");
  const [matchedOnlyStalls, setMatchedOnlyStalls] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [hosted, setHosted] = useState<CustomHostedRow[] | null>(null);
  const [hostedLoading, setHostedLoading] = useState(false);
  const [hostedError, setHostedError] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const fetchStores = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      if (typeFilter === "custom") {
        setStores([]);
        setTotalCount(0);
        setMatchedOnlyStalls(false);
        return;
      }
      const params = new URLSearchParams({
        type: typeFilter,
        status: statusFilter,
        page: String(page),
      });
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/admin/sites?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load sites.");

      const rows: StoreRow[] = (data.rows || []).map((row: any) => ({
        ...row,
        billing: { plan_name: row.planName ?? "No plan", subscription_plan: null },
      }));
      setStores(rows);
      setTotalCount(data.total || 0);
      setMatchedOnlyStalls(Boolean(data.matchedOnlyStalls));
    } catch (err: any) {
      console.error("Failed to fetch sites:", err);
      setStores([]);
      setTotalCount(0);
      setMatchedOnlyStalls(false);
      setListError(err?.message || "Could not load sites.");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, typeFilter]);

  // Custom hosted sites: reuse the existing hosting list (/api/admin/websites),
  // fetched once and kept for a few minutes so this page adds no extra hosting calls.
  const fetchHosted = useCallback(async () => {
    setHostedLoading(true);
    setHostedError(null);
    try {
      const cached = typeof window !== "undefined" ? sessionStorage.getItem(HOSTED_CACHE_KEY) : null;
      if (cached) {
        const parsed = JSON.parse(cached) as { at: number; rows: CustomHostedRow[] };
        if (Date.now() - parsed.at < HOSTED_CACHE_MS) {
          setHosted(parsed.rows);
          return;
        }
      }
      const res = await fetch("/api/admin/websites");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "The hosting list could not be loaded.");
      const rows = customHostedRows(data.websites);
      setHosted(rows);
      sessionStorage.setItem(HOSTED_CACHE_KEY, JSON.stringify({ at: Date.now(), rows }));
    } catch (err: any) {
      setHosted([]);
      setHostedError(err?.message || "The hosting list could not be loaded.");
    } finally {
      setHostedLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  const showHosted = typeFilter === "all" || typeFilter === "custom";
  useEffect(() => {
    if (showHosted && hosted === null && !hostedLoading) fetchHosted();
  }, [showHosted, hosted, hostedLoading, fetchHosted]);

  useEffect(() => {
    setPage(0);
  }, [search, statusFilter, typeFilter]);

  const q = search.trim().toLowerCase();
  const visibleHosted = (hosted || []).filter(
    (h) => !q || h.name.toLowerCase().includes(q) || (h.host || "").toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Sites</h1>
        <p className="text-muted-foreground">
          Every store, website and custom hosted site on the platform
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, address, domain or owner email"
                aria-label="Search sites"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                className="pl-9"
              />
            </div>
            <Select value={typeFilter} onValueChange={(v) => setTypeFilter(parseSiteTypeFilter(v))}>
              <SelectTrigger className="w-full sm:w-[180px]" aria-label="Filter by type">
                <SelectValue placeholder="Filter by type" />
              </SelectTrigger>
              <SelectContent>
                {SITE_TYPE_FILTERS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={setStatusFilter}
              disabled={typeFilter === "custom"}
            >
              <SelectTrigger className="w-full sm:w-[200px]" aria-label="Filter by status">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      {typeFilter !== "custom" && (
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg">
              {totalCount}{" "}
              {typeFilter === "store"
                ? `store${totalCount !== 1 ? "s" : ""}`
                : typeFilter === "website"
                ? `website${totalCount !== 1 ? "s" : ""}`
                : `store${totalCount !== 1 ? "s" : ""} and websites`}
            </CardTitle>
            <Badge variant="outline">
              Page {page + 1} of {totalPages}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {loading && stores.length === 0 ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : listError ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <p className="text-sm text-muted-foreground">{listError}</p>
              <Button variant="outline" size="sm" onClick={() => fetchStores()}>
                Try again
              </Button>
            </div>
          ) : stores.length === 0 ? (
            matchedOnlyStalls ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <p className="text-lg font-medium text-foreground">
                  This is a stall.
                </p>
                <p className="text-sm text-muted-foreground">
                  Find it in{" "}
                  <Link href="/admin/stalls" className="font-medium text-foreground underline underline-offset-4 hover:opacity-80">
                    Stalls &amp; Reports
                  </Link>
                  .
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-lg font-medium text-muted-foreground">
                  No sites found
                </p>
                <p className="text-sm text-muted-foreground">
                  Try adjusting your search or filter criteria
                </p>
              </div>
            )
          ) : (
            <>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Address</TableHead>
                      <TableHead>Owner</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead className="hidden 2xl:table-cell">Created</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stores.map((store) => (
                      <TableRow key={store.id}>
                        <TableCell className="font-medium">
                          <Link
                            href={`/admin/stores/${store.id}`}
                            className="hover:underline"
                          >
                            {store.name}
                          </Link>
                          <div className="mt-2 sm:hidden">
                            <AdminEditStoreButton storeId={store.id} label="Edit" size="sm" />
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={store.type === "website" ? "secondary" : "outline"}>
                            {SITE_TYPE_LABELS[store.type]}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <code className="whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-xs">
                              {store.subdomain}
                            </code>
                            {store.domainStatus && (
                              <span
                                title={`${store.domainStatus.domain} (${store.domainStatus.verification_status} / SSL: ${store.domainStatus.ssl_status})`}
                                className="inline-flex items-center"
                              >
                                <Globe
                                  className={`h-3.5 w-3.5 ${
                                    store.domainStatus.verification_status === "verified" &&
                                    store.domainStatus.ssl_status === "active"
                                      ? "text-green-600"
                                      : store.domainStatus.verification_status === "failed"
                                      ? "text-destructive"
                                      : "text-amber-500"
                                  }`}
                                />
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="max-w-[180px]">
                            <p className="truncate text-sm">
                              {store.owner?.full_name || "—"}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {store.owner?.email || "No owner"}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <StoreStatusBadge status={store.status} />
                            <Badge variant={store.access_mode === "password" ? "secondary" : "outline"}>
                              {store.access_mode === "password" ? "Locked" : "Public"}
                            </Badge>
                            {(() => {
                              const eff = getEffectiveState(store);
                              if (eff === "active" || eff === "password_locked") return null;
                              return (
                                <Badge
                                  variant={
                                    eff === "trashed" || eff === "disabled" || eff === "suspended_unpaid"
                                      ? "destructive"
                                      : "secondary"
                                  }
                                >
                                  {eff === "suspended_unpaid"
                                    ? "Suspended"
                                    : eff === "paused_full"
                                    ? "Paused"
                                    : eff === "paused_checkout"
                                    ? "Browse-Only"
                                    : eff === "trashed"
                                    ? "Trashed"
                                    : "Disabled"}
                                </Badge>
                              );
                            })()}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {store.billing?.plan_name || "No plan"}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground 2xl:table-cell">
                          {new Date(store.created_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <AdminEditStoreButton
                              storeId={store.id}
                              label="Edit"
                              size="sm"
                            />
                            <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                              <Link
                                href={`/admin/stores/${store.id}`}
                                aria-label={`View ${store.name} details`}
                                title="View details"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </Link>
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${store.name}`}>
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                  <Link href={`/admin/stores/${store.id}/theme-editor`}>
                                    <Palette className="mr-2 h-4 w-4" />
                                    Edit theme
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`/admin/stores/${store.id}/pages`}>
                                    <FileText className="mr-2 h-4 w-4" />
                                    Pages
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`/admin/stores/${store.id}?tab=messages`}>
                                    <MessageSquare className="mr-2 h-4 w-4" />
                                    Messages
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <a
                                    href={`https://${store.subdomain}.pixeocommerce.com`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <Globe className="mr-2 h-4 w-4" />
                                    Open live store
                                  </a>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {store.is_disabled ? (
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setToggleTarget({ store, action: "enable" });
                                      setDisableNote("");
                                    }}
                                  >
                                    <CheckCircle2 className="mr-2 h-4 w-4 text-green-600" />
                                    Re-enable store
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() => {
                                      setToggleTarget({ store, action: "disable" });
                                      setDisableReason("admin");
                                      setDisableNote("");
                                    }}
                                  >
                                    <Ban className="mr-2 h-4 w-4" />
                                    Disable store
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between pt-4">
                <p className="text-sm text-muted-foreground">
                  Showing {page * PAGE_SIZE + 1}–
                  {Math.min((page + 1) * PAGE_SIZE, totalCount)} of{" "}
                  {totalCount}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    disabled={page === 0}
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setPage((p) => Math.min(totalPages - 1, p + 1))
                    }
                    disabled={page >= totalPages - 1}
                  >
                    Next
                    <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
      )}

      {showHosted && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg">Custom hosted sites</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  Sites we host that are not linked to a store. Open them to check them; changes are made in their own code.
                </p>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/admin/websites">Hosting details</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {hostedLoading && hosted === null ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : hostedError ? (
              <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                <p className="text-sm text-muted-foreground">
                  We could not load the hosting list. Custom hosted sites will show here once it loads.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    sessionStorage.removeItem(HOSTED_CACHE_KEY);
                    fetchHosted();
                  }}
                >
                  Try again
                </Button>
              </div>
            ) : visibleHosted.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {q ? "No custom hosted sites match your search." : "No custom hosted sites right now."}
              </p>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Address</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Updated</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleHosted.map((site) => (
                      <TableRow key={site.projectId}>
                        <TableCell className="font-medium">{site.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{SITE_TYPE_LABELS.custom}</Badge>
                        </TableCell>
                        <TableCell>
                          {site.host ? (
                            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{site.host}</code>
                          ) : (
                            <span className="text-sm text-muted-foreground">No address yet</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={site.isPaused ? "secondary" : "outline"}>
                            {site.isPaused ? "Paused" : "Online"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {site.updatedAt ? new Date(site.updatedAt).toLocaleDateString() : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {site.url ? (
                            <Button variant="ghost" size="sm" asChild>
                              <a href={site.url} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="mr-1 h-3.5 w-3.5" />
                                Open
                              </a>
                            </Button>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(toggleTarget)} onOpenChange={(open) => !open && setToggleTarget(null)}>
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {toggleTarget?.action === "disable"
                ? `Disable ${toggleTarget.store.name}?`
                : `Re-enable ${toggleTarget?.store.name}?`}
            </DialogTitle>
            <DialogDescription>
              {toggleTarget?.action === "disable"
                ? "Visitors will see the Store Unavailable page and headless APIs will stop serving."
                : "This will clear the disable flag and restore storefront access."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {toggleTarget?.action === "disable" && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Reason</label>
                <Select value={disableReason} onValueChange={setDisableReason}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin decision</SelectItem>
                    <SelectItem value="policy">Policy violation</SelectItem>
                    <SelectItem value="fraud">Fraud / risk</SelectItem>
                    <SelectItem value="owner_request">Owner request</SelectItem>
                    <SelectItem value="unpaid">Unpaid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Note (audit log)</label>
              <Input
                placeholder="Optional internal note"
                value={disableNote}
                onChange={(e) => setDisableNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToggleTarget(null)} disabled={toggling}>
              Cancel
            </Button>
            <Button
              variant={toggleTarget?.action === "disable" ? "destructive" : "default"}
              disabled={toggling}
              onClick={async () => {
                if (!toggleTarget) return;
                setToggling(true);
                try {
                  const res = await fetch("/api/admin/store-status", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      storeId: toggleTarget.store.id,
                      action: toggleTarget.action,
                      disabledReason:
                        toggleTarget.action === "disable" ? disableReason : undefined,
                      notes: disableNote.trim() || undefined,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.error || "Action failed");
                  toast.success(
                    toggleTarget.action === "disable" ? "Store disabled" : "Store re-enabled"
                  );
                  setToggleTarget(null);
                  await fetchStores();
                } catch (err: any) {
                  toast.error(err?.message || "Action failed");
                } finally {
                  setToggling(false);
                }
              }}
            >
              {toggling ? "Saving..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
