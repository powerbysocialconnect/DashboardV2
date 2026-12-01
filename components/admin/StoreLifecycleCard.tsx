"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  PauseCircle,
  PlayCircle,
  Trash2,
  RotateCcw,
  ShieldAlert,
  Loader2,
} from "lucide-react";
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
  publicStatus?: string | null;
  purgeAfter?: string | null;
  onUpdated?: () => void | Promise<void>;
}

export function StoreLifecycleCard({
  storeId,
  subdomain,
  publicStatus = "active",
  purgeAfter,
  onUpdated,
}: StoreLifecycleCardProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [pauseReason, setPauseReason] = useState("maintenance");
  const [publicNoticeCopy, setPublicNoticeCopy] = useState("");
  const [pauseNotePrivate, setPauseNotePrivate] = useState("");
  const [confirmSubdomain, setConfirmSubdomain] = useState("");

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

  const statusLabel =
    publicStatus === "paused_full"
      ? "Paused (Full Holding Page)"
      : publicStatus === "paused_checkout"
      ? "Paused (Checkout Disabled)"
      : publicStatus === "trashed"
      ? "Trashed (30-Day Recovery)"
      : "Active";

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="text-lg">Website Lifecycle</CardTitle>
            <CardDescription>
              Pause public access, disable checkout only, move to 30-day Trash, or permanently delete.
            </CardDescription>
          </div>
          <Badge
            variant={
              publicStatus === "trashed"
                ? "destructive"
                : publicStatus?.startsWith("paused")
                ? "secondary"
                : "default"
            }
          >
            {statusLabel}
          </Badge>
        </div>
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

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="destructive" disabled={loading}>
                <ShieldAlert className="mr-1.5 h-4 w-4" />
                Permanent Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Permanently delete {subdomain}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes the store, products, pages, and domains while preserving order
                  financial snapshots. Type <strong>{subdomain}</strong> to confirm.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <Input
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
