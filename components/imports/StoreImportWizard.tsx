"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Globe,
  Loader2,
  Package,
  Palette,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Upload,
} from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  ImportCheckSummary,
  ImportDuplicateMode,
  ImportMethod,
  ImportSource,
} from "@/lib/imports/types";

interface StepProgress {
  done: boolean;
  pausedByQuota?: boolean;
  status: string;
  processed: number;
  total: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  imagesUploaded: number;
  redirectsCreated: number;
  failedItems: Array<{ id: string; name: string; reason: string }>;
}

const PLATFORM_CARDS: Array<{
  id: ImportSource;
  name: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  supportsLink: boolean;
  exportSteps: string[];
}> = [
  {
    id: "shopify",
    name: "Shopify",
    subtitle: "Paste your store link or upload your export file",
    icon: ShoppingBag,
    supportsLink: true,
    exportSteps: [
      "Open your Shopify admin and click Products.",
      "Click Export in the top right.",
      "Choose All products and Plain CSV file, then upload it here.",
    ],
  },
  {
    id: "woocommerce",
    name: "WooCommerce",
    subtitle: "Paste your store link or upload your export file",
    icon: ShoppingCart,
    supportsLink: true,
    exportSteps: [
      "Open WordPress and go to Products > All Products.",
      "Click Export at the top of the page.",
      "Click Generate CSV and upload the downloaded file here.",
    ],
  },
  {
    id: "wix",
    name: "Wix",
    subtitle: "Upload your Wix product export file (.csv)",
    icon: Globe,
    supportsLink: false,
    exportSteps: [
      "Open your Wix dashboard and go to Store Products > Products.",
      "Click More Actions > Export.",
      "Save the .csv file and upload it here.",
    ],
  },
  {
    id: "csv",
    name: "Other / Spreadsheet",
    subtitle: "Upload a CSV file from Excel, Google Sheets, or another shop",
    icon: FileSpreadsheet,
    supportsLink: false,
    exportSteps: [
      "Include columns for Name, Price, Description, Category, Image URL, Size, Colour, SKU, and Stock.",
      "Save or download your sheet as a .csv file.",
      "Upload it here and we will match your columns automatically.",
    ],
  },
];

export function StoreImportWizard({
  storeId,
  resumeImportId,
}: {
  storeId: string;
  resumeImportId?: string | null;
}) {
  const [step, setStep] = useState<"platform" | "source" | "check" | "running" | "done">(
    resumeImportId ? "running" : "platform"
  );
  const [platform, setPlatform] = useState<ImportSource>("shopify");
  const [method, setMethod] = useState<ImportMethod>("csv");
  const [storeUrl, setStoreUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [hasPermission, setHasPermission] = useState(false);

  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportCheckSummary | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<ImportDuplicateMode>("skip");
  const [publishImmediately, setPublishImmediately] = useState(false);

  const [progress, setProgress] = useState<StepProgress | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undoneMessage, setUndoneMessage] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishedMessage, setPublishedMessage] = useState<string | null>(null);

  const activePlatform = PLATFORM_CARDS.find((p) => p.id === platform) ?? PLATFORM_CARDS[0];

  useEffect(() => {
    if (resumeImportId) {
      void runImportLoop(resumeImportId, undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeImportId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError(null);
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError("This export file is larger than 4 MB. Split it into smaller files and try again.");
      return;
    }
    const text = await file.text();
    setFileName(file.name);
    setCsvText(text);
  };

  const handleCheck = async () => {
    setError(null);
    if (!hasPermission) {
      setError("Please tick the box to confirm you own this store or have permission to copy it.");
      return;
    }
    setChecking(true);
    try {
      const res = await fetch(`/api/dashboard/stores/${encodeURIComponent(storeId)}/imports/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          method === "link"
            ? { method: "link", source: platform, storeUrl, hasPermission }
            : { method: "csv", source: platform === "csv" ? undefined : platform, csvText, fileName, hasPermission }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not check your store.");
        return;
      }
      setSummary(data as ImportCheckSummary);
      setStep("check");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  };

  const runImportLoop = async (importId: string, maxItemsToImport?: number | null) => {
    setError(null);
    setStep("running");

    while (true) {
      const res = await fetch(
        `/api/dashboard/stores/${encodeURIComponent(storeId)}/imports/${encodeURIComponent(importId)}/step`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            duplicateMode,
            publishImmediately,
            ...(typeof maxItemsToImport === "number" ? { maxItemsToImport } : {}),
          }),
        }
      );
      const data = (await res.json()) as StepProgress & { error?: string };
      if (!res.ok) {
        setError(data.error || "Something went wrong while moving your products.");
        break;
      }
      setProgress(data);
      if (data.done || data.pausedByQuota) {
        setStep("done");
        break;
      }
    }
  };

  const handleUndo = async () => {
    const id = summary?.importId || resumeImportId;
    if (!id) return;
    setUndoing(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/dashboard/stores/${encodeURIComponent(storeId)}/imports/${encodeURIComponent(id)}/undo`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not undo this import.");
        return;
      }
      setUndoneMessage(
        data.message ||
          `Import undone. Removed ${data.removedProducts} products, ${data.removedCategories} categories, and ${data.removedImages} images.`
      );
    } finally {
      setUndoing(false);
    }
  };

  const handleShowOnStore = async () => {
    const id = summary?.importId || resumeImportId;
    if (!id) return;
    setPublishing(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/dashboard/stores/${encodeURIComponent(storeId)}/imports/${encodeURIComponent(id)}/publish`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not make products live.");
        return;
      }
      setPublishedMessage(`${data.publishedCount} products are now visible on your store.`);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-8">
      <header>
        <h1 className={ui.heading}>Bring your products over</h1>
        <p className={`mt-2 max-w-[65ch] ${ui.muted}`}>
          Move your products, photos, and categories from another shop in a few minutes. Passwords, payment details, apps, and theme code are never copied.
        </p>
      </header>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Step 1: Choose platform */}
      {step === "platform" && (
        <div className="space-y-4">
          <p className="text-base font-medium text-[#141312]">Where is your store today?</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {PLATFORM_CARDS.map((card) => {
              const CardIcon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    setPlatform(card.id);
                    setMethod(card.supportsLink ? "link" : "csv");
                    setError(null);
                    setStep("source");
                  }}
                  className={`${ui.panel} flex flex-col items-start gap-3 p-5 text-left transition-colors hover:border-[#141312]/40 hover:bg-[#FAF8F6]`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F5F3F1] text-[#141312]">
                    <CardIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-base font-semibold text-[#141312]">{card.name}</p>
                    <p className={`mt-1 text-sm leading-snug ${ui.muted}`}>{card.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 2: Paste link or upload export file */}
      {step === "source" && (
        <div className="space-y-5 rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">
              Import from {activePlatform.name}
            </h2>
            <Button type="button" variant="ghost" size="sm" onClick={() => setStep("platform")}>
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Change platform
            </Button>
          </div>

          {activePlatform.supportsLink && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMethod("link")}
                className={`flex items-center gap-2.5 rounded-lg border p-3.5 text-left text-sm font-medium transition-colors ${
                  method === "link"
                    ? "border-primary bg-primary/5 text-foreground"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <Globe className="h-4 w-4 shrink-0" />
                Paste your store&apos;s web address
              </button>
              <button
                type="button"
                onClick={() => setMethod("csv")}
                className={`flex items-center gap-2.5 rounded-lg border p-3.5 text-left text-sm font-medium transition-colors ${
                  method === "csv"
                    ? "border-primary bg-primary/5 text-foreground"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0" />
                Upload your export file (.csv)
              </button>
            </div>
          )}

          {method === "link" ? (
            <div className="space-y-2">
              <Label htmlFor="import-store-url">Your store&apos;s web address</Label>
              <Input
                id="import-store-url"
                value={storeUrl}
                onChange={(e) => setStoreUrl(e.target.value)}
                placeholder="https://yourstore.com"
              />
              <p className="text-xs text-muted-foreground">
                No password or login needed. If your store is password-protected, choose &ldquo;Upload your export file (.csv)&rdquo; instead.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted/50 p-4 text-xs text-muted-foreground">
                <p className="mb-1.5 font-medium text-foreground">
                  How to get your {activePlatform.name} export file:
                </p>
                <ol className="list-decimal space-y-1 pl-4">
                  {activePlatform.exportSteps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </div>

              <div className="space-y-2">
                <Label htmlFor="import-csv-file">Export file (.csv, up to 4 MB)</Label>
                <label
                  htmlFor="import-csv-file"
                  className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-center transition-colors hover:border-primary/60 hover:bg-muted/30"
                >
                  <Upload className="h-6 w-6 text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">
                    {fileName || "Choose your export file (.csv)"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Up to 10,000 rows per file
                  </span>
                  <input
                    id="import-csv-file"
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={handleFileChange}
                  />
                </label>
              </div>
            </div>
          )}

          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={hasPermission}
              onChange={(e) => setHasPermission(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-input"
            />
            <span className="text-foreground">
              I own this store or have permission to copy its products and photos.
            </span>
          </label>

          <div className="flex justify-end">
            <Button
              type="button"
              disabled={checking || (method === "csv" ? !csvText : !storeUrl.trim())}
              onClick={handleCheck}
            >
              {checking ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Checking your products...
                </>
              ) : (
                <>
                  Check products
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Check step */}
      {step === "check" && summary && (
        <div className="space-y-5 rounded-xl border border-border bg-card p-6">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              We found {summary.productCount} products, {summary.categoryCount} categories, and{" "}
              {summary.imageCount} images
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Everything starts as Hidden (draft) so you can check it first, unless you turn on &ldquo;Show on my store straight away&rdquo;.
            </p>
          </div>

          {summary.planLimit.exceedsCap && summary.planLimit.message && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm text-foreground">
              <p className="font-medium">{summary.planLimit.message}</p>
            </div>
          )}

          {summary.warnings.length > 0 && (
            <div className="space-y-1 rounded-lg border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground">
              {summary.warnings.slice(0, 5).map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </div>
          )}

          {/* 5 example product cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {summary.previewCards.map((card) => (
              <div
                key={card.externalKey}
                className="flex items-center gap-3 rounded-lg border border-border p-2.5"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                  {card.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={card.imageUrl}
                      alt={card.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Package className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{card.name}</p>
                  <p className="text-xs text-muted-foreground">
                    £{card.price.toFixed(2)}
                    {card.category ? ` · ${card.category}` : ""}
                    {card.variantCount > 0 ? ` · ${card.variantCount} options` : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {summary.duplicateCount > 0 && (
            <div className="space-y-2 rounded-lg border border-border p-3.5">
              <p className="text-sm font-medium text-foreground">
                {summary.duplicateCount} products match items you already have
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={duplicateMode === "skip" ? "default" : "outline"}
                  onClick={() => setDuplicateMode("skip")}
                >
                  Skip ones I already have
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={duplicateMode === "update" ? "default" : "outline"}
                  onClick={() => setDuplicateMode("update")}
                >
                  Update them
                </Button>
              </div>
              {duplicateMode === "update" && (
                <p className="text-xs text-muted-foreground">
                  Updates name, description, price, and stock only. Existing photos, categories, options, and live visibility stay untouched.
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between rounded-lg border border-border p-3.5">
            <div>
              <p className="text-sm font-medium text-foreground">Show on my store straight away</p>
              <p className="text-xs text-muted-foreground">
                Off by default so imported products stay hidden until you review them.
              </p>
            </div>
            <Switch checked={publishImmediately} onCheckedChange={setPublishImmediately} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="ghost" onClick={() => setStep("source")}>
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back
            </Button>
            <div className="flex flex-wrap gap-2">
              {summary.planLimit.exceedsCap && (summary.planLimit.remainingSlots ?? 0) > 0 ? (
                <>
                  <Button
                    type="button"
                    onClick={() =>
                      runImportLoop(summary.importId, summary.planLimit.remainingSlots)
                    }
                  >
                    Import the first {summary.planLimit.remainingSlots}
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/dashboard/billing">Upgrade plan</Link>
                  </Button>
                </>
              ) : summary.planLimit.exceedsCap && summary.planLimit.remainingSlots === 0 ? (
                <Button asChild>
                  <Link href="/dashboard/billing">Upgrade plan</Link>
                </Button>
              ) : (
                <Button type="button" onClick={() => runImportLoop(summary.importId)}>
                  Import {summary.productCount} products
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Step 4: Progress */}
      {step === "running" && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-6">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <h2 className="text-lg font-semibold text-foreground">Moving your products...</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Keep this tab open while we move your products. If you close it, we&apos;ll pause and carry on when you&apos;re back.
          </p>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{
                width: `${
                  progress && progress.total > 0
                    ? Math.min(100, Math.round((progress.processed / progress.total) * 100))
                    : 8
                }%`,
              }}
            />
          </div>
          {progress && (
            <p className="text-xs text-muted-foreground">
              {progress.processed} of {progress.total} checked · {progress.createdCount} added ·{" "}
              {progress.imagesUploaded} photos saved
            </p>
          )}
        </div>
      )}

      {/* Step 5: Done */}
      {step === "done" && progress && (
        <div className="space-y-5 rounded-xl border border-border bg-card p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                {progress.createdCount} products added
                {progress.updatedCount > 0 ? `, ${progress.updatedCount} updated` : ""}
                {progress.failedCount > 0 ? `. ${progress.failedCount} need a look.` : "."}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {progress.imagesUploaded} photos saved to your store · {progress.redirectsCreated} old product links set up automatically.
              </p>
            </div>
          </div>

          {progress.pausedByQuota && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm">
              Your store ran out of image storage space partway through. Upgrade your plan to continue the remaining products.
            </div>
          )}

          {publishedMessage && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700">
              {publishedMessage}
            </div>
          )}

          {undoneMessage && (
            <div className="rounded-lg border border-border bg-muted/50 p-3 text-sm text-foreground">
              {undoneMessage}
            </div>
          )}

          {progress.failedItems.length > 0 && (
            <div className="space-y-2 rounded-lg border border-border p-4">
              <p className="text-sm font-medium text-foreground">Items that need a look</p>
              <ul className="space-y-1.5 text-xs">
                {progress.failedItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{item.name}</span>
                    <span className="text-muted-foreground">{item.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!undoneMessage && (
            <div className="flex flex-wrap items-center gap-2.5">
              {!publishImmediately && !publishedMessage && progress.createdCount > 0 && (
                <Button type="button" disabled={publishing} onClick={handleShowOnStore}>
                  <Eye className="mr-1.5 h-4 w-4" />
                  {publishing ? "Showing products..." : "Show these on your store"}
                </Button>
              )}
              <Button asChild variant="outline">
                <Link href="/dashboard/theme">
                  <Palette className="mr-1.5 h-4 w-4" />
                  Use my categories in my theme
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard/products">View products</Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={undoing}
                onClick={handleUndo}
              >
                <RotateCcw className="mr-1.5 h-4 w-4" />
                {undoing ? "Undoing..." : "Undo this import"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
