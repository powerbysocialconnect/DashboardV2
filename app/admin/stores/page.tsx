"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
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

interface StoreRow {
  id: string;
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
  const supabase = createClient();

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const fetchStores = useCallback(async () => {
    setLoading(true);
    try {
      let matchedIds: string[] | null = null;
      if (search.trim()) {
        const findRes = await fetch(
          `/api/admin/stores/find?q=${encodeURIComponent(search.trim())}&limit=50`
        );
        if (!findRes.ok) {
          setStores([]);
          setTotalCount(0);
          setLoading(false);
          return;
        }
        const findData = await findRes.json();
        matchedIds = (findData.stores || []).map((s: any) => s.id);
      }

      if (matchedIds && matchedIds.length === 0) {
        setStores([]);
        setTotalCount(0);
        setLoading(false);
        return;
      }

      let query = supabase
        .from("stores")
        .select(
          "id, name, subdomain, status, access_mode, public_status, is_disabled, billing_status, grace_ends_at, created_at, owner_id",
          { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }

      if (matchedIds) {
        query = query.in("id", matchedIds);
      }

      const { data, count, error } = await query;
      if (error) {
        console.error("Store query error:", error);
        throw error;
      }

      // Collect all owner IDs from stores
      const ownerIds = (data || [])
        .map((row: any) => row.owner_id)
        .filter(Boolean);

      // Fetch profiles for all owners separately (bypasses RLS issues with joins)
      let profileMap: Record<string, any> = {};
      if (ownerIds.length > 0) {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("id, email, full_name, subscription_plan, subscription_status")
          .in("id", ownerIds);

        if (profileData) {
          profileData.forEach((p: any) => {
            profileMap[p.id] = p;
          });
        }
      }

      // Also check subscription_events for latest plan info
      let latestEventsByOwner: Record<string, string> = {};
      if (ownerIds.length > 0) {
        const { data: eventData } = await supabase
          .from("subscription_events")
          .select("user_id, plan_name, created_at")
          .in("user_id", ownerIds)
          .order("created_at", { ascending: false });

        if (eventData) {
          eventData.forEach((evt: any) => {
            if (!latestEventsByOwner[evt.user_id]) {
              latestEventsByOwner[evt.user_id] = evt.plan_name;
            }
          });
        }
      }

      // Fetch custom domain status for displayed stores
      const storeIds = (data || []).map((row: any) => row.id).filter(Boolean);
      const domainMap: Record<string, { domain: string; verification_status: string; ssl_status: string }> = {};
      if (storeIds.length > 0) {
        const { data: domainRows } = await supabase
          .from("store_domains")
          .select("store_id, domain, is_primary, verification_status, ssl_status")
          .in("store_id", storeIds)
          .neq("verification_status", "removed")
          .order("is_primary", { ascending: false });

        for (const d of domainRows || []) {
          if (!domainMap[d.store_id]) {
            domainMap[d.store_id] = {
              domain: d.domain,
              verification_status: d.verification_status,
              ssl_status: d.ssl_status,
            };
          }
        }
      }

      const rows: StoreRow[] = (data || []).map((row: any) => {
        const profile = profileMap[row.owner_id] || null;
        
        // Priority: Subscription Events > Profile subscription_plan > "Free"
        const planName = latestEventsByOwner[row.owner_id] || 
                        profile?.subscription_plan || 
                        "Free";

        return {
          id: row.id as string,
          name: row.name as string,
          subdomain: row.subdomain as string,
          status: row.status as StoreStatus,
          access_mode: row.access_mode ?? null,
          public_status: row.public_status ?? null,
          is_disabled: row.is_disabled ?? false,
          billing_status: row.billing_status ?? null,
          grace_ends_at: row.grace_ends_at ?? null,
          created_at: row.created_at as string,
          owner: profile ? { email: profile.email, full_name: profile.full_name, subscription_plan: profile.subscription_plan } : null,
          billing: { 
            plan_name: planName,
            subscription_plan: profile?.subscription_plan || null
          },
          domainStatus: domainMap[row.id] || null,
        };
      });

      setStores(rows);
      setTotalCount(count || 0);
    } catch (err) {
      console.error("Failed to fetch stores:", err);
    } finally {
      setLoading(false);
    }
  }, [supabase, page, statusFilter, search]);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  useEffect(() => {
    setPage(0);
  }, [search, statusFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Stores</h1>
        <p className="text-muted-foreground">
          Manage all stores on the platform
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, subdomain, domain, or owner email..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[200px]">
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
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg">
              {totalCount} store{totalCount !== 1 ? "s" : ""}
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
          ) : stores.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-lg font-medium text-muted-foreground">
                No stores found
              </p>
              <p className="text-sm text-muted-foreground">
                Try adjusting your search or filter criteria
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Store Name</TableHead>
                      <TableHead>Subdomain</TableHead>
                      <TableHead>Owner</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead>Created</TableHead>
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
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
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
                            {store.billing?.plan_name || "Free"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(store.created_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button variant="ghost" size="sm" asChild>
                              <Link href={`/admin/stores/${store.id}`}>
                                <ExternalLink className="mr-1 h-3.5 w-3.5" />
                                View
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
