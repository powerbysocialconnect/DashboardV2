"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  PauseCircle,
  PlayCircle,
  Trash2,
  RotateCcw,
  ShieldAlert,
  Loader2,
  Ban,
  CheckCircle2,
  CreditCard,
} from "lucide-react";
import { deletePlanNote, type DeletePreview } from "@/lib/billing/deletePlanNote";
import { getEffectiveState } from "@/lib/stores/storeState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface StoreLifecycleCardProps {
  storeId: string;
  subdomain: string;
  isWebsite?: boolean;
  publicStatus?: string | null;
  billingStatus?: string | null;
  isDisabled?: boolean | null;
  disabledReason?: string | null;
  disabledAt?: string | null;
  suspendedAt?: string | null;
  graceEndsAt?: string | null;
  purgeAfter?: string | null;
  onUpdated?: () => void | Promise<void>;
}

export function StoreLifecycleCard({
  storeId,
  subdomain,
  isWebsite = false,
  publicStatus = "active",
  billingStatus = "active",
  isDisabled = false,
  disabledReason,
  disabledAt,
  suspendedAt,
  graceEndsAt,
  purgeAfter,
  onUpdated,
}: StoreLifecycleCardProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [pauseReason, setPauseReason] = useState("maintenance");
  const [disabledReasonInput, setDisabledReasonInput] = useState("admin");
  const [publicNoticeCopy, setPublicNoticeCopy] = useState("");
  const [pauseNotePrivate, setPauseNotePrivate] = useState("");
  const [graceDateInput, setGraceDateInput] = useState(
    graceEndsAt ? graceEndsAt.slice(0, 10) : ""
  );
  const [confirmSubdomain, setConfirmSubdomain] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePreview, setDeletePreview] = useState<DeletePreview | "loading" | "failed">("loading");
  const noun = isWebsite ? "website" : "store";

  useEffect(() => {
    if (!deleteOpen) return;
    let current = true;
    fetch(`/api/admin/store-status?storeId=${encodeURIComponent(storeId)}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("No preview");
        const preview: DeletePreview = await res.json();
        if (current) setDeletePreview(preview);
      })
      .catch(() => {
        if (current) setDeletePreview("failed");
      });
    return () => {
      current = false;
      setDeletePreview("loading");
    };
  }, [deleteOpen, storeId]);

  const callLifecycle = async (payload: Record<string, unknown>, redirectToList = false) => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/store-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lifecycle action failed");
      toast.success("Store lifecycle updated");
      if (redirectToList) {
        router.push("/admin/stores");
      } else {
        await onUpdated?.();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setLoading(false);
    }
  };

  const effectiveState = getEffectiveState({
    public_status: publicStatus,
    billing_status: billingStatus,
    is_disabled: isDisabled,
    grace_ends_at: graceEndsAt,
  });

  const statusLabel =
    effectiveState === "trashed"
      ? "Closed / Trash (30d Recovery)"
      : effectiveState === "suspended_unpaid"
        ? "Suspended (Unpaid)"
        : effectiveState === "disabled"
          ? `Disabled (${disabledReason || "admin"})`
          : effectiveState === "paused_full"
            ? "Paused (Full Holding Page)"
            : effectiveState === "paused_checkout"
              ? "Paused (Browse-Only)"
              : "Active";

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="text-lg">Store Status & Lifecycle</CardTitle>
            <CardDescription>
              Unified store gate controls: pause, disable with reason, suspend for unpaid, comp,
              close to trash, or permanently delete.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">Billing: {billingStatus || "active"}</Badge>
            <Badge
              variant={
                effectiveState === "trashed" ||
                effectiveState === "disabled" ||
                effectiveState === "suspended_unpaid"
                  ? "destructive"
                  : effectiveState.startsWith("paused")
                    ? "secondary"
                    : "default"
              }
            >
              {statusLabel}
            </Badge>
          </div>
        </div>
        {(disabledAt || suspendedAt || graceEndsAt) && (
          <p className="text-xs text-muted-foreground pt-1">
            {disabledAt && `Disabled ${new Date(disabledAt).toLocaleString()}. `}
            {suspendedAt && `Suspended ${new Date(suspendedAt).toLocaleString()}. `}
            {graceEndsAt && `Grace ends ${new Date(graceEndsAt).toLocaleDateString()}.`}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Pause Reason</Label>
            <Select value={pauseReason} onValueChange={setPauseReason}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="maintenance">Scheduled Maintenance</SelectItem>
                <SelectItem value="merchant_request">Merchant Request</SelectItem>
                <SelectItem value="payment_overdue">Payment Overdue</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Private Admin Note</Label>
            <Input
              placeholder="Internal note (not shown publicly)"
              value={pauseNotePrivate}
              onChange={(e) => setPauseNotePrivate(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Public Notice Copy (Optional)</Label>
          <Textarea
            rows={2}
            placeholder="Message shown on holding page or checkout-paused banner..."
            value={publicNoticeCopy}
            onChange={(e) => setPublicNoticeCopy(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {publicStatus !== "active" && (
            <Button
              size="sm"
              disabled={loading}
              onClick={() =>
                callLifecycle({
                  action: publicStatus === "trashed" ? "restore" : "resume",
                })
              }
            >
              {loading ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : publicStatus === "trashed" ? (
                <RotateCcw className="mr-1.5 h-4 w-4" />
              ) : (
                <PlayCircle className="mr-1.5 h-4 w-4" />
              )}
              {publicStatus === "trashed" ? "Restore from Trash" : "Resume Website"}
            </Button>
          )}

          {publicStatus !== "trashed" && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={loading}
                onClick={() =>
                  callLifecycle({
                    action: "pause",
                    mode: "full",
                    pauseReason,
                    pauseNotePrivate,
                    publicNoticeCopy,
                  })
                }
              >
                <PauseCircle className="mr-1.5 h-4 w-4" />
                Pause Full Site
              </Button>

              <Button
                size="sm"
                variant="outline"
                disabled={loading}
                onClick={() =>
                  callLifecycle({
                    action: "pause",
                    mode: "checkout",
                    pauseReason,
                    pauseNotePrivate,
                    publicNoticeCopy,
                  })
                }
              >
                <PauseCircle className="mr-1.5 h-4 w-4" />
                Pause Checkout Only
              </Button>

              <Button
                size="sm"
                variant="secondary"
                disabled={loading}
                onClick={() => callLifecycle({ action: "trash", notes: pauseNotePrivate })}
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                Move to Trash (30d)
              </Button>
            </>
          )}

          {publicStatus === "trashed" && (
            <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
              <AlertDialogTrigger asChild>
                <Button size="sm" variant="destructive" disabled={loading}>
                  <ShieldAlert className="mr-1.5 h-4 w-4" />
                  Permanent Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="break-words">Permanently delete {subdomain}?</AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-3">
                      <p>
                        The {noun}, its {isWebsite ? "pages" : "products, pages"} and domains are deleted straight
                        away. This can&apos;t be undone.{isWebsite ? "" : " Order records are kept."}
                      </p>
                      <p aria-live="polite">{deletePlanNote(deletePreview)}</p>
                      <p>
                        Type <strong className="break-all">{subdomain}</strong> to confirm.
                      </p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <Input
                  aria-label={`Type ${subdomain} to confirm`}
                  placeholder={subdomain}
                  value={confirmSubdomain}
                  onChange={(e) => setConfirmSubdomain(e.target.value)}
                />
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={loading || confirmSubdomain !== subdomain}
                    onClick={() =>
                      callLifecycle(
                        { action: "permanent_delete", confirmSubdomain },
                        true
                      )
                    }
                  >
                    Delete Forever
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        {/* Disable / Re-enable & Billing Suspension Controls */}
        <div className="border-t pt-4 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1.5 min-w-[180px]">
              <Label className="text-xs">Disable Reason</Label>
              <Select value={disabledReasonInput} onValueChange={setDisabledReasonInput}>
                <SelectTrigger className="h-9">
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
            {!isDisabled ? (
              <Button
                size="sm"
                variant="destructive"
                disabled={loading}
                onClick={() =>
                  callLifecycle({
                    action: "disable",
                    disabledReason: disabledReasonInput,
                    notes: pauseNotePrivate,
                  })
                }
              >
                <Ban className="mr-1.5 h-4 w-4" />
                Disable Store
              </Button>
            ) : (
              <Button
                size="sm"
                variant="default"
                disabled={loading}
                onClick={() =>
                  callLifecycle({
                    action: "enable",
                    notes: pauseNotePrivate,
                  })
                }
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                Re-enable Store
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {billingStatus !== "suspended" ? (
              <Button
                size="sm"
                variant="outline"
                disabled={loading}
                onClick={() =>
                  callLifecycle({
                    action: "suspend_unpaid",
                    notes: pauseNotePrivate || "Suspended for unpaid billing",
                  })
                }
              >
                <CreditCard className="mr-1.5 h-4 w-4" />
                Suspend for Unpaid
              </Button>
            ) : (
              <Button
                size="sm"
                variant="default"
                disabled={loading}
                onClick={() =>
                  callLifecycle({
                    action: "lift_suspension",
                    notes: pauseNotePrivate,
                  })
                }
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                Lift Suspension
              </Button>
            )}

            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() =>
                callLifecycle({
                  action: "comp_billing",
                  notes: pauseNotePrivate || "Billing comped by admin",
                })
              }
            >
              Comp Billing (Free)
            </Button>

            <div className="inline-flex items-center gap-1.5">
              <Input
                type="date"
                className="h-8 w-[150px] text-xs"
                value={graceDateInput}
                onChange={(e) => setGraceDateInput(e.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={loading || !graceDateInput}
                onClick={() =>
                  callLifecycle({
                    action: "extend_grace",
                    graceEndsAt: new Date(graceDateInput).toISOString(),
                    notes: pauseNotePrivate,
                  })
                }
              >
                Extend Grace
              </Button>
            </div>
          </div>
        </div>

        {publicStatus === "trashed" && purgeAfter && (
          <p className="text-xs text-muted-foreground">
            Scheduled for permanent purge after {new Date(purgeAfter).toLocaleDateString()}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
