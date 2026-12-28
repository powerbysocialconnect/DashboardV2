"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { ReturnDaysSetting } from "@/components/issues/ReturnDaysSetting";
import { UsageMeters } from "@/components/dashboard/UsageMeters";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { OrderNotesCard } from "@/components/dashboard/settings/OrderNotesCard";
import { PricesIncludeVatCard } from "@/components/dashboard/settings/PricesIncludeVatCard";
import { UseCheckoutPageCard } from "@/components/dashboard/settings/UseCheckoutPageCard";
import { StoreAccessCard, type StoreAccessSettings } from "@/components/dashboard/settings/StoreAccessCard";
import {
  restoredPatch,
  showRestored,
  publishStoreStatusChange,
  subscribeToStoreStatusChanges,
  type MerchantStoreStatusPatch,
} from "@/components/dashboard/StoreStatusBanner";
import { Separator } from "@/components/ui/separator";
import { useDashboardSiteMode } from "@/components/dashboard/SiteModeContext";
import { getContentSchema } from "@/lib/custom-storefront/registry";
import { getPlan, isRecognizedPlanName } from "@/lib/billing/plans";
import type { Store } from "@/types/database";
import { toast } from "sonner";
import {
  Save,
  Check,
  Settings,
  Image as ImageIcon,
  AlertTriangle,
  CreditCard,
  CheckCircle2,
  ExternalLink,
  Truck,
  Download,
  RotateCcw,
  Trash2,
} from "lucide-react";

const CURRENCIES = [
  { value: "USD", label: "USD — US Dollar" },
  { value: "EUR", label: "EUR — Euro" },
  { value: "GBP", label: "GBP — British Pound" },
  { value: "CAD", label: "CAD — Canadian Dollar" },
  { value: "AUD", label: "AUD — Australian Dollar" },
];

type SettingsStore = Store & StoreAccessSettings & { current_plan_name?: string | null };

export default function SettingsPage() {
  const w = useSiteWords();
  const siteMode = useDashboardSiteMode();
  const supabase = createClient();
  const [store, setStore] = useState<SettingsStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [description, setDescription] = useState("");
  const [currency, setCurrency] = useState("GBP");
  const [hidePlatformBadge, setHidePlatformBadge] = useState(false);

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error: storeError } = await supabase
        .from("stores")
        .select("id, name, description, currency, branding, current_plan_name, stripe_connected, stripe_account_id, subdomain, custom_storefront_url, public_status, billing_status, is_disabled, disabled_reason, paused_at, access_mode, storefront_page")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (storeError) {
        console.error("Failed to load store:", storeError);
        toast.error(storeError.message || `Could not load ${w.site} settings.`);
      }

      if (data) {
        const s = data as unknown as SettingsStore;
        setStore(s);
        setDescription(s.description || "");
        setCurrency(s.currency || "GBP");
        const b = (s.branding || {}) as Record<string, unknown>;
        setHidePlatformBadge(Boolean(b.hidePlatformBadge));
      }

      setLoading(false);
    }
    init();
  }, [supabase]);

  async function handleSave() {
    if (!store) {
      toast.error(`${w.Site} is not loaded. Refresh the page and try again.`);
      return;
    }
    setSaving(true);
    try {
      // Read the latest branding first, so saving here never overwrites the browser
      // icon that Brand and logo may have saved since this page loaded.
      const { data: fresh } = await supabase
        .from("stores")
        .select("branding")
        .eq("id", store.id)
        .maybeSingle();
      const existingBranding = ((fresh?.branding ?? store.branding) || {}) as Record<string, unknown>;
      const canRemoveBranding = getPlan(store.current_plan_name).features.removeBranding;
      const nextBranding = {
        ...existingBranding,
        ...(canRemoveBranding ? { hidePlatformBadge } : {}),
      };

      const { data: updated, error } = await supabase
        .from("stores")
        .update({
          description: description || null,
          currency,
          branding: nextBranding,
          updated_at: new Date().toISOString(),
        })
        .eq("id", store.id)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      if (!updated) {
        toast.error(
          `Could not save changes. You may not have permission to update this ${w.site}, or it was removed.`
        );
        return;
      }

      setStore((prev) =>
        prev
          ? {
              ...prev,
              description,
              currency,
              branding: nextBranding,
            }
          : null
      );
      setSaved(true);
      toast.success("Settings saved.");
      setTimeout(() => setSaved(false), 3000);
    } catch (err: unknown) {
      console.error("Failed to save settings:", err);
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Something went wrong while saving.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => subscribeToStoreStatusChanges((storeId, patch) => {
    setStore((previous) => previous?.id === storeId ? { ...previous, ...patch } : previous);
  }), []);

  function updateStoreStatus(patch: MerchantStoreStatusPatch) {
    if (!store) return;
    publishStoreStatusChange(store.id, patch);
  }

  async function requestLifecycleAction(action: "disable" | "enable" | "close" | "restore") {
    if (!store) throw new Error("Store settings are unavailable.");

    const response = await fetch(`/api/dashboard/stores/${store.id}/disable`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Failed to ${action} store.`);
    return data;
  }

  async function setStoreOffline(offline: boolean) {
    await requestLifecycleAction(offline ? "disable" : "enable");
    updateStoreStatus({ is_disabled: offline, disabled_reason: offline ? "owner_request" : null });
    toast.success(offline ? `${w.Site} taken offline.` : `${w.Site} re-opened.`);
  }

  async function handleStoreLifecycleAction(action: "close" | "restore") {
    try {
      const data = await requestLifecycleAction(action);
      if (action === "close") {
        updateStoreStatus({
          public_status: "trashed",
          trashed_at: data.trashed_at ?? new Date().toISOString(),
          purge_after: data.purge_after ?? null,
        });
        toast.success(`${w.Site} moved to trash. You can restore it within 30 days.`);
      } else {
        updateStoreStatus(restoredPatch(data));
        showRestored(w.Site, data);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to ${action} store.`);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="mb-2 h-9 w-48" />
          <Skeleton className="h-5 w-72" />
        </div>
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
        <Skeleton className="h-32" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight">{w.Site} details</h1>
          <p className="text-muted-foreground">
            {siteMode
              ? "Your website description, contact details and brand"
              : "Your store description, currency, contact details and how customers pay you"}
          </p>
        </div>
        <Button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="w-full shrink-0 sm:w-auto"
        >
          {saved ? (
            <>
              <Check className="mr-2 h-4 w-4" />
              Saved
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Saving..." : "Save Changes"}
            </>
          )}
        </Button>
      </div>

      {/* Stripe Connection */}
      {!siteMode && (
        <Card id="payments" className={store?.stripe_account_id ? "border-green-200 bg-green-50/10" : "border-amber-200 bg-amber-50/10"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5" />
              Payment Integration
            </CardTitle>
            <CardDescription>
              Connect your Stripe account to receive payments from customers
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                {store?.stripe_connected ? (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100 text-green-600">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                ) : store?.stripe_account_id ? (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                    <AlertTriangle className="h-6 w-6" />
                  </div>
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                    <CreditCard className="h-6 w-6" />
                  </div>
                )}
                <div>
                  <p className="font-semibold text-sm">
                    {store?.stripe_connected 
                      ? "Stripe Connected" 
                      : store?.stripe_account_id 
                      ? "Onboarding Incomplete" 
                      : "Stripe Not Connected"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {store?.stripe_connected 
                      ? `Account ID: ${store.stripe_account_id}` 
                      : store?.stripe_account_id
                      ? "Complete your setup to start receiving payments."
                      : "You need to connect a Stripe account to accept payments."}
                  </p>
                </div>
              </div>
              
              <Button 
                variant={store?.stripe_connected ? "outline" : "default"}
                size="sm"
                onClick={async () => {
                  try {
                    const res = await fetch(`/api/dashboard/stores/${store?.id}/connect-stripe`, { method: "POST" });
                    const data = await res.json();
                    if (data.url) {
                      window.location.href = data.url;
                    } else {
                      alert("Failed to start Stripe onboarding: " + (data.error || "Unknown error"));
                    }
                  } catch (err) {
                    console.error("Stripe connect error:", err);
                    alert("An error occurred while connecting to Stripe.");
                  }
                }}
              >
                {store?.stripe_account_id ? (
                  <>
                    <ExternalLink className="mr-2 h-4 w-4" />
                    {store?.stripe_connected ? "View/Update Stripe Account" : "Complete Setup"}
                  </>
                ) : (
                  <>Connect Stripe</>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Plan & usage */}
      {store && (
        <Card id="plan-usage">
          <CardHeader>
            <CardTitle>Plan &amp; usage</CardTitle>
            <CardDescription>
              {store.current_plan_name ? `You're on ${isRecognizedPlanName(store.current_plan_name) ? getPlan(store.current_plan_name).displayName : store.current_plan_name}. ` : ""}Limits reset or update with your plan. Bandwidth is an estimate.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <UsageMeters storeId={store.id} variant="plan" isWebsite={siteMode} />
          </CardContent>
        </Card>
      )}

      {/* General Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            General Information
          </CardTitle>
          <CardDescription>
            Basic information about your {w.site}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
            <ImageIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Your {w.site} name, logo and browser icon are in{" "}
              <Link href="/dashboard/settings/brand" className="font-medium text-foreground underline underline-offset-4">
                Brand and logo
              </Link>
              .
            </span>
          </p>

          <div className="space-y-2">
            <Label htmlFor="storeDescription">{w.Site} description</Label>
            <Textarea
              id="storeDescription"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setSaved(false);
              }}
              placeholder={siteMode ? "A brief description of your website..." : "A brief description of your store and what you sell..."}
              rows={3}
            />
          </div>

          {/* A website sells nothing, so currency does nothing there. The saved value is kept. */}
          {!siteMode && (
          <div className="space-y-2">
            <Label htmlFor="currency">Currency</Label>
            <Select
              value={currency}
              onValueChange={(val) => {
                setCurrency(val);
                setSaved(false);
              }}
            >
              <SelectTrigger id="currency" className="w-full sm:w-[300px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          )}
        </CardContent>
      </Card>

      {/* Footer badge */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Footer badge
          </CardTitle>
          <CardDescription>The small PixeoCommerce credit in your {w.site} footer</CardDescription>
        </CardHeader>
        <CardContent>
        <div className="rounded-lg border p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Hide &ldquo;Built with PixeoCommerce&rdquo; footer badge</p>
              <p className="text-xs text-muted-foreground">
                {getPlan(store?.current_plan_name).features.removeBranding
                  ? "Turn on to remove the PixeoCommerce credit link from your site footer."
                  : "Available on Basic Site and higher plans."}
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Hide Built with PixeoCommerce footer badge"
              checked={hidePlatformBadge}
              disabled={!getPlan(store?.current_plan_name).features.removeBranding}
              onChange={(e) => {
                setHidePlatformBadge(e.target.checked);
                setSaved(false);
              }}
            />
          </div>
        </div>
        </CardContent>
      </Card>

      {!siteMode && store && (
        <Card id="returns">
          <CardHeader>
            <CardTitle>Returns</CardTitle>
            <CardDescription>How long customers can send things back if they change their mind.</CardDescription>
          </CardHeader>
          <CardContent>
            <ReturnDaysSetting storeId={store.id} />
          </CardContent>
        </Card>
      )}

      {!siteMode && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Product tabs
            </CardTitle>
            <CardDescription>Tabs like Details, Materials and Size &amp; fit that show on every product.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">Change or hide them per product on the product page.</p>
              <Button variant="outline" className="min-h-11" asChild>
                <Link href="/dashboard/settings/product-tabs">Edit tabs</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {store && getContentSchema(store) && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Storefront Content
            </CardTitle>
            <CardDescription>Edit the header, product tab defaults, trust row, size guide and footer.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Site-wide text</p>
                <p className="text-xs text-muted-foreground">Changes show on your storefront after it refreshes</p>
              </div>
              <Button variant="outline" asChild>
                <Link href="/dashboard/settings/storefront-content">Edit content</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Fulfillment Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5" />
            Shipping & Fulfillment
          </CardTitle>
          <CardDescription>
            Configure how you deliver products to your customers
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Shipping Methods</p>
              <p className="text-xs text-muted-foreground">
                Manage your delivery rates and estimated times
              </p>
            </div>
            <Button variant="outline" asChild>
              <Link href="/dashboard/shipping">
                Configure Methods
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {store && !siteMode && <OrderNotesCard storeId={store.id} />}

      {store && !siteMode && <PricesIncludeVatCard storeId={store.id} />}
      {store && !siteMode && <UseCheckoutPageCard storeId={store.id} />}

      {store && (
        <StoreAccessCard
          key={store.id}
          store={store}
          onAccessUpdate={updateStoreStatus}
          onOffline={() => setStoreOffline(true)}
          onReopen={() => setStoreOffline(false)}
        />
      )}

      <Separator />

      {/* Danger Zone */}
      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            Danger Zone
          </CardTitle>
          <CardDescription>
            Irreversible and destructive actions for your {w.site}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {store && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
              <div>
                <p className="text-sm font-medium">Export {w.site} data</p>
                <p className="text-xs text-muted-foreground">
                  Download your products or orders as CSV files before closing or migrating.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <a href={`/api/dashboard/stores/${store.id}/export?type=products`}>
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Products CSV
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={`/api/dashboard/stores/${store.id}/export?type=orders`}>
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Orders CSV
                  </a>
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-4">
            <div>
              <p className="text-sm font-medium">
                {store?.public_status === "trashed" ? `Restore closed ${w.site}` : `Close ${w.site} (move to Trash)`}
              </p>
              <p className="text-xs text-muted-foreground">
                {store?.public_status === "trashed"
                  ? store.paused_at
                    ? `Your ${w.site} is closed, and it was paused by support. Contact support to restore it.`
                    : `Your ${w.site} is currently closed in Trash. Restore it within 30 days to bring it back.`
                  : `Closes your ${siteMode ? "website" : "storefront"} with a 30-day restore window before permanent removal.`}
              </p>
            </div>
            {store?.public_status === "trashed" ? (
              <Button
                variant="outline"
                size="sm"
                disabled={Boolean(store.paused_at) || Boolean(
                  store.disabled_reason
                    ? !["owner_request", "unpaid"].includes(store.disabled_reason)
                    : store.is_disabled
                )}
                onClick={() => handleStoreLifecycleAction("restore")}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Restore {w.site}
              </Button>
            ) : (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm">
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Close {w.site}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Close your {w.site} and move it to Trash?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Your {w.site} goes offline right away. Its plan stops renewing, so you are not charged for it again, unless another of your sites uses the same plan. You have 30 days to restore it or export your data before it can be permanently deleted.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => handleStoreLifecycleAction("close")}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Yes, close {w.site}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
