"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileSpreadsheet,
  Globe,
  ImageOff,
  Loader2,
  Package,
  Palette,
  RefreshCw,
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
import { formatPrice } from "@/lib/currency";
import { extractCsvHeaders, guessGenericMapping } from "@/lib/imports/columnMatcher";
import type {
  GenericCsvColumnMapping,
  ImportCheckSummary,
  ImportDuplicateMode,
  ImportFailedPhotoEntry,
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
  failedPhotoCount?: number;
  failedPhotos?: ImportFailedPhotoEntry[];
  redirectsCreated: number;
  failedItems: Array<{ id: string; name: string; reason: string }>;
}

interface RecentImportRow {
  id: string;
  source: ImportSource;
  method: ImportMethod;
  status: string;
  source_url: string | null;
  file_name: string | null;
  publish_immediately?: boolean | null;
  draft_count?: number;
  total_items: number;
  processed_items: number;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  failed_count: number;
  images_uploaded: number;
  redirects_created: number;
  summary?: {
    failedPhotoCount?: number;
    failedPhotos?: ImportFailedPhotoEntry[];
  } | null;
  created_at: string;
  finished_at: string | null;
  undone_at: string | null;
}

const SOURCE_LABELS: Record<ImportSource, string> = {
  shopify: "Shopify",
  woocommerce: "WooCommerce",
  wix: "Wix",
  csv: "Spreadsheet",
};

const CORE_COLUMN_FIELDS: Array<{
  key: keyof GenericCsvColumnMapping;
  label: string;
  required?: boolean;
  missingMessage?: string;
}> = [
  {
    key: "name",
    label: "Which column is the product name?",
    required: true,
    missingMessage: "Choose a column for the product name.",
  },
  {
    key: "price",
    label: "Which column is the price?",
    required: true,
    missingMessage: "Choose a column for the price.",
  },
  { key: "salePrice", label: "Sale price (optional)" },
  { key: "description", label: "Description (optional)" },
  { key: "category", label: "Category (optional)" },
  { key: "imageUrl", label: "Photo link (optional)" },
];

const EXTRA_COLUMN_FIELDS: Array<{
  key: keyof GenericCsvColumnMapping;
  label: string;
}> = [
  { key: "size", label: "Size (optional)" },
  { key: "colour", label: "Colour (optional)" },
  { key: "sku", label: "SKU / item code (optional)" },
  { key: "stock", label: "Stock quantity (optional)" },
];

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

function formatImportDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function StoreImportWizard({
  storeId,
  storeCurrency = "GBP",
  resumeImportId,
}: {
  storeId: string;
  storeCurrency?: string;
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
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [columnMapping, setColumnMapping] = useState<GenericCsvColumnMapping>({});
  const [guessedAllRequired, setGuessedAllRequired] = useState(false);
  const [showMoreColumns, setShowMoreColumns] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);

  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportCheckSummary | null>(null);
  const [brokenPreviewKeys, setBrokenPreviewKeys] = useState<Record<string, boolean>>({});
  const [duplicateMode, setDuplicateMode] = useState<ImportDuplicateMode>("skip");
  const [publishImmediately, setPublishImmediately] = useState(false);

  const [activeImportId, setActiveImportId] = useState<string | null>(resumeImportId ?? null);
  const [activeMaxItems, setActiveMaxItems] = useState<number | null | undefined>(undefined);
  const [runError, setRunError] = useState<string | null>(null);
  const [progress, setProgress] = useState<StepProgress | null>(null);

  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [confirmUndoId, setConfirmUndoId] = useState<string | null>(null);
  const [undoneMessage, setUndoneMessage] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [publishedMessage, setPublishedMessage] = useState<string | null>(null);

  const [recentImports, setRecentImports] = useState<RecentImportRow[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [recentFeedback, setRecentFeedback] = useState<Record<string, string>>({});
  const [publishedRecentIds, setPublishedRecentIds] = useState<Record<string, boolean>>({});

  const activePlatform = PLATFORM_CARDS.find((p) => p.id === platform) ?? PLATFORM_CARDS[0];
  const displayCurrency = summary?.storeCurrency || storeCurrency || "GBP";

  const loadRecentImports = useCallback(async () => {
    try {
      const res = await fetch(`/api/dashboard/stores/${encodeURIComponent(storeId)}/imports`);
      if (!res.ok) return;
      const data = (await res.json()) as { imports?: RecentImportRow[] };
      const rows = (data.imports ?? []).filter((r) => r.status !== "ready");
      setRecentImports(rows);
    } catch {
      // Silently ignore background list load errors
    } finally {
      setLoadingRecent(false);
    }
  }, [storeId]);

  useEffect(() => {
    void loadRecentImports();
  }, [loadRecentImports]);

  const runImportLoop = async (importId: string, maxItemsToImport?: number | null) => {
    setError(null);
    setRunError(null);
    setActiveImportId(importId);
    setActiveMaxItems(maxItemsToImport);
    setStep("running");

    while (true) {
      try {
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

        let data: (StepProgress & { error?: string }) | null = null;
        try {
          data = (await res.json()) as StepProgress & { error?: string };
        } catch {
          setRunError("Connection lost while moving your products. Your progress so far is saved.");
          break;
        }

        if (!res.ok || !data) {
          setRunError(
            data?.error || "Something went wrong while moving your products. Your progress so far is saved."
          );
          break;
        }

        setProgress(data);
        if (data.done || data.pausedByQuota) {
          setStep("done");
          void loadRecentImports();
          break;
        }
      } catch {
        setRunError("Connection lost while moving your products. Your progress so far is saved.");
        break;
      }
    }
  };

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
    const headers = extractCsvHeaders(text);
    const guessed = guessGenericMapping(headers);
    setCsvHeaders(headers);
    setColumnMapping(guessed);
    setGuessedAllRequired(Boolean(guessed.name && guessed.price));
  };

  const handleCheck = async () => {
    setError(null);
    if (!hasPermission) {
      setError("Please tick the box to confirm you own this store or have permission to copy it.");
      return;
    }
    if (platform === "csv" && csvHeaders.length > 0) {
      if (!columnMapping.name) {
        setError("Choose which column has the product name.");
        return;
      }
      if (!columnMapping.price) {
        setError("Choose which column has the price.");
        return;
      }
    }
    setChecking(true);
    try {
      const cleanedMapping: GenericCsvColumnMapping = {};
      if (platform === "csv") {
        for (const [k, v] of Object.entries(columnMapping)) {
          if (v) cleanedMapping[k as keyof GenericCsvColumnMapping] = v;
        }
      }
      const res = await fetch(`/api/dashboard/stores/${encodeURIComponent(storeId)}/imports/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          method === "link"
            ? { method: "link", source: platform, storeUrl, hasPermission }
            : {
                method: "csv",
                source: platform === "csv" ? undefined : platform,
                csvText,
                fileName,
                hasPermission,
                ...(platform === "csv" ? { columnMapping: cleanedMapping } : {}),
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not check your store.");
        return;
      }
      setSummary(data as ImportCheckSummary);
      setBrokenPreviewKeys({});
      setUndoneMessage(null);
      setPublishedMessage(null);
      setConfirmUndoId(null);
      setStep("check");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  };

  const handleUndo = async (importId: string, context: "done" | "recent") => {
    setUndoingId(importId);
    setError(null);
    try {
      const res = await fetch(
        `/api/dashboard/stores/${encodeURIComponent(storeId)}/imports/${encodeURIComponent(importId)}/undo`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not undo this import.");
        return;
      }
      const msg =
        data.message ||
        `Import undone. Removed ${data.removedProducts} products, ${data.removedCategories} categories, and ${data.removedImages} images.`;
      setConfirmUndoId(null);
      if (context === "done") {
        setUndoneMessage(msg);
      } else {
        setRecentFeedback((prev) => ({ ...prev, [importId]: msg }));
      }
      await loadRecentImports();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setUndoingId(null);
    }
  };

  const handleShowOnStore = async (importId: string, context: "done" | "recent") => {
    setPublishingId(importId);
    setError(null);
    try {
      const res = await fetch(
        `/api/dashboard/stores/${encodeURIComponent(storeId)}/imports/${encodeURIComponent(importId)}/publish`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not make products live.");
        return;
      }
      const count = Number(data.publishedCount ?? 0);
      const msg =
        count === 1
          ? "1 product is now visible on your store."
          : `${count} products are now visible on your store.`;
      if (context === "done") {
        setPublishedMessage(msg);
      } else {
        setRecentFeedback((prev) => ({ ...prev, [importId]: msg }));
        setPublishedRecentIds((prev) => ({ ...prev, [importId]: true }));
      }
      await loadRecentImports();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setPublishingId(null);
    }
  };

  const currentDoneImportId = summary?.importId || activeImportId || resumeImportId;
  const failedPhotos = progress?.failedPhotos ?? [];
  const failedPhotoCount =
    progress?.failedPhotoCount ?? failedPhotos.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="max-w-4xl space-y-8 pb-24 sm:pb-8">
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
        <div className="space-y-8">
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
                      setFileName("");
                      setCsvText("");
                      setCsvHeaders([]);
                      setColumnMapping({});
                      setGuessedAllRequired(false);
                      setShowMoreColumns(false);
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

          {/* Recent imports list */}
          {!loadingRecent && recentImports.length > 0 && (
            <section className="space-y-3" aria-label="Recent imports">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-base font-medium text-[#141312]">Recent imports</h2>
              </div>
              <div className={`${ui.panel} divide-y divide-border`}>
                {recentImports.map((imp) => {
                  const sourceLabel = SOURCE_LABELS[imp.source] ?? imp.source;
                  const addedText =
                    imp.created_count === 1
                      ? "1 product added"
                      : `${imp.created_count} products added`;
                  const isUndone = imp.status === "undone";
                  const isCompleted = imp.status === "completed";
                  const isPaused = imp.status === "paused";
                  const isConfirmingUndo = confirmUndoId === imp.id;
                  const isUndoing = undoingId === imp.id;
                  const isPublishing = publishingId === imp.id;
                  const rowPhotoFails = imp.summary?.failedPhotoCount ?? 0;

                  return (
                    <div key={imp.id} className="space-y-3 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-foreground">{sourceLabel}</p>
                            {imp.file_name && (
                              <span className="truncate text-xs text-muted-foreground">
                                ({imp.file_name})
                              </span>
                            )}
                            {isUndone && (
                              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                                Undone
                              </span>
                            )}
                            {isPaused && (
                              <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-800">
                                Paused
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {formatImportDate(imp.created_at)} · {addedText}
                            {imp.updated_count > 0 ? ` · ${imp.updated_count} updated` : ""}
                            {rowPhotoFails > 0
                              ? ` · ${rowPhotoFails} ${rowPhotoFails === 1 ? "photo" : "photos"} could not be copied`
                              : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isPaused && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => void runImportLoop(imp.id)}
                            >
                              Continue
                              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                            </Button>
                          )}
                          {isCompleted &&
                            imp.created_count > 0 &&
                            ((imp.draft_count ?? (imp.publish_immediately ? 0 : imp.created_count)) > 0 &&
                            !publishedRecentIds[imp.id] ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isPublishing || isUndoing}
                                onClick={() => void handleShowOnStore(imp.id, "recent")}
                              >
                                <Eye className="mr-1.5 h-3.5 w-3.5" />
                                {isPublishing ? "Showing..." : "Show these on your store"}
                              </Button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                On your store
                              </span>
                            ))}
                          {isCompleted && !isConfirmingUndo && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              disabled={isUndoing || isPublishing}
                              onClick={() => setConfirmUndoId(imp.id)}
                            >
                              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                              Undo this import
                            </Button>
                          )}
                        </div>
                      </div>

                      {isConfirmingUndo && (
                        <div className="flex flex-col gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-xs text-foreground">
                            Remove the products, categories, links, and photos from this import? Products with orders will be kept.
                          </p>
                          <div className="flex shrink-0 items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isUndoing}
                              onClick={() => setConfirmUndoId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={isUndoing}
                              onClick={() => void handleUndo(imp.id, "recent")}
                            >
                              {isUndoing ? "Undoing..." : "Yes, undo import"}
                            </Button>
                          </div>
                        </div>
                      )}

                      {recentFeedback[imp.id] && (
                        <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-foreground">
                          {recentFeedback[imp.id]}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Step 2: Paste link or upload export file */}
      {step === "source" && (
        <div className="space-y-5 rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between gap-2">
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
                  {platform === "csv"
                    ? "How to prepare your spreadsheet:"
                    : `How to get your ${activePlatform.name} export file:`}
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

              {/* Column matcher for Other / Spreadsheet */}
              {platform === "csv" && csvHeaders.length > 0 && (
                <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                  <div>
                    <p className="text-sm font-medium text-foreground">Match your columns</p>
                    <p className="text-xs text-muted-foreground">
                      {guessedAllRequired
                        ? "We guessed the columns from your file. Change any that look wrong."
                        : "Tell us what each column is."}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {CORE_COLUMN_FIELDS.map((field) => {
                      const isMissingRequired = Boolean(field.required && !columnMapping[field.key]);
                      return (
                        <div key={field.key} className="space-y-1">
                          <Label htmlFor={`col-map-${field.key}`} className="text-xs">
                            {field.label}
                          </Label>
                          <select
                            id={`col-map-${field.key}`}
                            aria-invalid={isMissingRequired}
                            value={columnMapping[field.key] ?? ""}
                            onChange={(e) =>
                              setColumnMapping((prev) => ({
                                ...prev,
                                [field.key]: e.target.value || undefined,
                              }))
                            }
                            className={`flex h-9 w-full rounded-md border bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                              isMissingRequired ? "border-amber-500/70" : "border-input"
                            }`}
                          >
                            <option value="">{field.required ? "Choose a column..." : "Skip"}</option>
                            {csvHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                          {isMissingRequired && field.missingMessage && (
                            <p className="text-xs text-amber-700">{field.missingMessage}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowMoreColumns((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    {showMoreColumns ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        Hide extra columns
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        More columns (Size, Colour, SKU, Stock)
                      </>
                    )}
                  </button>

                  {showMoreColumns && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {EXTRA_COLUMN_FIELDS.map((field) => (
                        <div key={field.key} className="space-y-1">
                          <Label htmlFor={`col-map-${field.key}`} className="text-xs">
                            {field.label}
                          </Label>
                          <select
                            id={`col-map-${field.key}`}
                            value={columnMapping[field.key] ?? ""}
                            onChange={(e) =>
                              setColumnMapping((prev) => ({
                                ...prev,
                                [field.key]: e.target.value || undefined,
                              }))
                            }
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            <option value="">Skip</option>
                            {csvHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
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
              disabled={
                checking ||
                (method === "csv" ? !csvText : !storeUrl.trim()) ||
                (method === "csv" &&
                  platform === "csv" &&
                  csvHeaders.length > 0 &&
                  (!columnMapping.name || !columnMapping.price))
              }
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
              We found {summary.productCount} {summary.productCount === 1 ? "product" : "products"},{" "}
              {summary.categoryCount} {summary.categoryCount === 1 ? "category" : "categories"}, and{" "}
              {summary.imageCount} {summary.imageCount === 1 ? "image" : "images"}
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
            {summary.previewCards.map((card) => {
              const showImage = Boolean(card.imageUrl && !brokenPreviewKeys[card.externalKey]);
              return (
                <div
                  key={card.externalKey}
                  className="flex items-center gap-3 rounded-lg border border-border p-2.5"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                    {showImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={card.imageUrl!}
                        alt={card.name}
                        onError={() =>
                          setBrokenPreviewKeys((prev) => ({ ...prev, [card.externalKey]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{card.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatPrice(card.price, displayCurrency)}
                      {card.category ? ` · ${card.category}` : ""}
                      {card.variantCount > 0
                        ? ` · ${card.variantCount} ${card.variantCount === 1 ? "option" : "options"}`
                        : ""}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {summary.duplicateCount > 0 && (
            <div className="space-y-2 rounded-lg border border-border p-3.5">
              <p className="text-sm font-medium text-foreground">
                {summary.duplicateCount}{" "}
                {summary.duplicateCount === 1 ? "product matches an item" : "products match items"}{" "}
                you already have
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

          <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-3.5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Show on my store straight away</p>
              <p className="text-xs text-muted-foreground">
                Off by default so imported products stay hidden until you review them.
              </p>
            </div>
            <Switch
              className="shrink-0"
              checked={publishImmediately}
              onCheckedChange={setPublishImmediately}
            />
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
                  Import {summary.productCount} {summary.productCount === 1 ? "product" : "products"}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Step 4: Progress / Connection lost */}
      {step === "running" && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-6">
          {runError ? (
            <>
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Import paused</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{runError}</p>
                </div>
              </div>
              {progress && (
                <p className="text-xs text-muted-foreground">
                  {progress.processed} of {progress.total} checked · {progress.createdCount} added ·{" "}
                  {progress.imagesUploaded} {progress.imagesUploaded === 1 ? "photo" : "photos"} saved
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2.5">
                {activeImportId && (
                  <Button
                    type="button"
                    onClick={() => void runImportLoop(activeImportId, activeMaxItems)}
                  >
                    <RefreshCw className="mr-1.5 h-4 w-4" />
                    Try again
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setRunError(null);
                    setStep("platform");
                    void loadRecentImports();
                  }}
                >
                  Back to imports
                </Button>
              </div>
            </>
          ) : (
            <>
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
                  {progress.imagesUploaded} {progress.imagesUploaded === 1 ? "photo" : "photos"} saved
                </p>
              )}
            </>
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
                {progress.createdCount} {progress.createdCount === 1 ? "product" : "products"} added
                {progress.updatedCount > 0 ? `, ${progress.updatedCount} updated` : ""}
                {progress.failedCount > 0 ? `. ${progress.failedCount} need a look.` : "."}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {progress.imagesUploaded} {progress.imagesUploaded === 1 ? "photo" : "photos"} saved to your store
                {progress.redirectsCreated > 0
                  ? ` · ${progress.redirectsCreated} old product ${progress.redirectsCreated === 1 ? "link" : "links"} set up automatically.`
                  : "."}
              </p>
            </div>
          </div>

          {progress.pausedByQuota && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm">
              Your store ran out of image storage space partway through. Upgrade your plan to continue the remaining products.
            </div>
          )}

          {failedPhotoCount > 0 && (
            <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
              <div className="flex items-start gap-2.5">
                <ImageOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    {failedPhotoCount === 1
                      ? "1 photo could not be copied"
                      : `${failedPhotoCount} photos could not be copied`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    The products were still added. You can upload photos directly on those products.
                  </p>
                </div>
              </div>
              {failedPhotos.length > 0 && (
                <ul className="space-y-1 pl-6 text-xs text-foreground">
                  {failedPhotos.map((entry, idx) => (
                    <li key={`${entry.productName}-${idx}`} className="list-disc">
                      <span className="font-medium">{entry.productName}</span>
                      {entry.count > 1 ? ` (${entry.count} photos)` : ""}
                    </li>
                  ))}
                </ul>
              )}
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

          {!undoneMessage && currentDoneImportId && confirmUndoId === currentDoneImportId && (
            <div className="flex flex-col gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-foreground">
                Remove the products, categories, links, and photos from this import? Products with orders will be kept.
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={undoingId === currentDoneImportId}
                  onClick={() => setConfirmUndoId(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={undoingId === currentDoneImportId}
                  onClick={() => void handleUndo(currentDoneImportId, "done")}
                >
                  {undoingId === currentDoneImportId ? "Undoing..." : "Yes, undo import"}
                </Button>
              </div>
            </div>
          )}

          {!undoneMessage && (
            <div className="flex flex-wrap items-center gap-2.5">
              {!publishImmediately && !publishedMessage && progress.createdCount > 0 && currentDoneImportId && (
                <Button
                  type="button"
                  disabled={publishingId === currentDoneImportId}
                  onClick={() => void handleShowOnStore(currentDoneImportId, "done")}
                >
                  <Eye className="mr-1.5 h-4 w-4" />
                  {publishingId === currentDoneImportId ? "Showing products..." : "Show these on your store"}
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
              {currentDoneImportId && confirmUndoId !== currentDoneImportId && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  disabled={undoingId === currentDoneImportId}
                  onClick={() => setConfirmUndoId(currentDoneImportId)}
                >
                  <RotateCcw className="mr-1.5 h-4 w-4" />
                  {undoingId === currentDoneImportId ? "Undoing..." : "Undo this import"}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
