"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  FolderOpen,
  Globe,
  Link2,
  Loader2,
  Package,
  Search,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  isSafeLinkUrl,
  normalizeLinkValue,
  type LinkTargetType,
  type StructuredLinkValue,
} from "@/lib/themes/linkValue";

export interface LinkTargetOption {
  type: "page" | "category" | "product";
  id: string;
  label: string;
  href: string;
  subtitle?: string;
  imageUrl?: string | null;
  /** A built-in address (such as Blog): saved as a plain link to that address. */
  fixed?: boolean;
}

export interface LinkPickerProps {
  storeId: string;
  value: string | StructuredLinkValue | null | undefined;
  onChange: (next: string | StructuredLinkValue) => void;
  valueMode?: "url" | "structured";
  allowedTypes?: LinkTargetType[];
  placeholder?: string;
  disabled?: boolean;
}

const DEFAULT_TYPES: LinkTargetType[] = ["page", "category", "product", "custom"];

const TAB_LABELS: Record<LinkTargetType, string> = {
  page: "Pages",
  category: "Categories",
  product: "Products",
  custom: "Web address",
};

export function LinkPicker({
  storeId,
  value,
  onChange,
  valueMode = "url",
  allowedTypes = DEFAULT_TYPES,
  placeholder = "Choose a page, category, product, or paste a web address",
  disabled = false,
}: LinkPickerProps) {
  const normalized = useMemo(() => normalizeLinkValue(value), [value]);
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<LinkTargetType>(allowedTypes[0] ?? "page");
  const [query, setQuery] = useState("");
  const [customUrl, setCustomUrl] = useState(normalized.url);
  const [customError, setCustomError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [targets, setTargets] = useState<{
    pages: LinkTargetOption[];
    categories: LinkTargetOption[];
    products: LinkTargetOption[];
  }>({ pages: [], categories: [], products: [] });

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCustomUrl(normalized.url);
  }, [normalized.url]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  useEffect(() => {
    if (!open || !storeId || activeTab === "custom") return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          type: activeTab,
          ...(query.trim() ? { q: query.trim() } : {}),
        });
        const res = await fetch(
          `/api/dashboard/stores/${encodeURIComponent(storeId)}/link-targets?${params.toString()}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          pages?: LinkTargetOption[];
          categories?: LinkTargetOption[];
          products?: LinkTargetOption[];
        };
        setTargets((prev) => ({
          pages: data.pages ?? prev.pages,
          categories: data.categories ?? prev.categories,
          products: data.products ?? prev.products,
        }));
      } catch {
        // Ignore aborts
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, storeId, activeTab, query]);

  const emitSelection = (next: StructuredLinkValue) => {
    if (valueMode === "structured") {
      onChange(next);
    } else {
      onChange(next.url);
    }
    setOpen(false);
  };

  const handleApplyCustom = () => {
    const trimmed = customUrl.trim();
    if (!isSafeLinkUrl(trimmed)) {
      setCustomError("Enter a link starting with / or https://");
      return;
    }
    setCustomError(null);
    emitSelection({
      type: "custom",
      id: null,
      url: trimmed,
      label: trimmed || undefined,
    });
  };

  const activeItems =
    activeTab === "page"
      ? targets.pages
      : activeTab === "category"
        ? targets.categories
        : activeTab === "product"
          ? targets.products
          : [];

  const displayLabel = normalized.label || normalized.url || "";

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          data-testid="link-picker-trigger"
          className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-left text-sm transition-colors hover:bg-muted/40 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className={displayLabel ? "truncate text-foreground" : "truncate text-muted-foreground"}>
              {displayLabel || placeholder}
            </span>
          </span>
        </button>

        {displayLabel && !disabled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Clear link"
            className="h-9 w-9 shrink-0"
            onClick={() => emitSelection({ type: "custom", id: null, url: "" })}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {open && !disabled && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 rounded-lg border border-border bg-popover p-2.5 text-popover-foreground shadow-lg">
          <div className="mb-2 flex flex-wrap gap-1 border-b border-border pb-2">
            {allowedTypes.map((tab) => {
              const isSelected = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setQuery("");
                    setCustomError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {tab === "page" && <FileText className="h-3.5 w-3.5" />}
                  {tab === "category" && <FolderOpen className="h-3.5 w-3.5" />}
                  {tab === "product" && <Package className="h-3.5 w-3.5" />}
                  {tab === "custom" && <Globe className="h-3.5 w-3.5" />}
                  {TAB_LABELS[tab]}
                </button>
              );
            })}
          </div>

          {activeTab === "custom" ? (
            <div className="space-y-2">
              <Input
                value={customUrl}
                onChange={(e) => {
                  setCustomUrl(e.target.value);
                  setCustomError(null);
                }}
                placeholder="/pages/about or https://example.com"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplyCustom();
                  }
                }}
              />
              {customError && <p className="text-xs text-destructive">{customError}</p>}
              <div className="flex justify-end">
                <Button type="button" size="sm" onClick={handleApplyCustom}>
                  Use this link
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${TAB_LABELS[activeTab].toLowerCase()}...`}
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <div className="max-h-52 overflow-y-auto">
                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading...
                  </div>
                ) : activeItems.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No live {TAB_LABELS[activeTab].toLowerCase()} found.
                  </p>
                ) : (
                  <ul className="space-y-0.5">
                    {activeItems.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() =>
                            emitSelection(
                              item.fixed
                                ? { type: "custom", id: null, url: item.href, label: item.label }
                                : { type: item.type, id: item.id, url: item.href, label: item.label }
                            )
                          }
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                        >
                          <span className="truncate font-medium text-foreground">{item.label}</span>
                          {item.subtitle && (
                            <span className="shrink-0 truncate text-[11px] text-muted-foreground">
                              {item.subtitle}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
