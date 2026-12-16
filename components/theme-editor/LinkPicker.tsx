"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  FileText,
  FolderOpen,
  Globe,
  Link2,
  Loader2,
  Newspaper,
  Package,
  Search,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  builtInLinkLabel,
  isSafeLinkUrl,
  LINK_TYPE_LABELS,
  normalizeLinkValue,
  type LinkTargetType,
  type StructuredLinkValue,
} from "@/lib/themes/linkValue";

export interface LinkTargetOption {
  type: "page" | "category" | "product" | "post";
  id: string;
  label: string;
  href: string;
  subtitle?: string;
  imageUrl?: string | null;
  /** A built-in address (such as Home, Shop all, Blog, Contact) saved without a DB row id. */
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

type PickerTab = "all" | LinkTargetType;

const DEFAULT_TYPES: LinkTargetType[] = ["page", "category", "product", "post", "custom"];

const TAB_LABELS: Record<PickerTab, string> = {
  all: "All",
  page: "Pages",
  category: "Categories",
  product: "Products",
  post: "Blog posts",
  custom: "Custom link",
};

function TargetIcon({ type, className = "h-3.5 w-3.5 shrink-0" }: { type: LinkTargetType; className?: string }) {
  if (type === "page") return <FileText className={className} aria-hidden="true" />;
  if (type === "category") return <FolderOpen className={className} aria-hidden="true" />;
  if (type === "product") return <Package className={className} aria-hidden="true" />;
  if (type === "post") return <Newspaper className={className} aria-hidden="true" />;
  return <Globe className={className} aria-hidden="true" />;
}

export function LinkPicker({
  storeId,
  value,
  onChange,
  valueMode = "url",
  allowedTypes = DEFAULT_TYPES,
  placeholder,
  disabled = false,
}: LinkPickerProps) {
  const normalized = useMemo(() => normalizeLinkValue(value), [value]);
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PickerTab>("all");
  const [query, setQuery] = useState("");
  const [customUrl, setCustomUrl] = useState(normalized.url);
  const [customError, setCustomError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [meta, setMeta] = useState<{ isWebsite: boolean; hasBlog: boolean }>({
    isWebsite: false,
    hasBlog: false,
  });
  const [targets, setTargets] = useState<{
    pages: LinkTargetOption[];
    categories: LinkTargetOption[];
    products: LinkTargetOption[];
    posts: LinkTargetOption[];
  }>({ pages: [], categories: [], products: [], posts: [] });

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
          { signal: controller.signal, cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          isWebsite?: boolean;
          hasBlog?: boolean;
          pages?: LinkTargetOption[];
          categories?: LinkTargetOption[];
          products?: LinkTargetOption[];
          posts?: LinkTargetOption[];
        };
        setMeta({
          isWebsite: Boolean(data.isWebsite),
          hasBlog: Boolean(data.hasBlog),
        });
        setTargets((prev) => ({
          pages: data.pages ?? prev.pages,
          categories: data.categories ?? prev.categories,
          products: data.products ?? prev.products,
          posts: data.posts ?? prev.posts,
        }));
      } catch {
        // Ignore aborts
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, storeId, activeTab, query]);

  const visibleTabs = useMemo<PickerTab[]>(() => {
    const filtered = allowedTypes.filter((t) => {
      if (meta.isWebsite && (t === "category" || t === "product")) return false;
      if (!meta.hasBlog && t === "post") return false;
      return true;
    });
    const hasSearchable = filtered.some((t) => t !== "custom");
    return hasSearchable ? ["all", ...filtered] : filtered;
  }, [allowedTypes, meta.isWebsite, meta.hasBlog]);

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
    });
  };

  const pickOption = (item: LinkTargetOption) => {
    emitSelection(
      item.fixed
        ? { type: "page", id: null, url: item.href, label: item.label }
        : { type: item.type, id: item.id, url: item.href, label: item.label }
    );
  };

  const groups = useMemo(() => {
    const allGroups: Array<{ type: LinkTargetOption["type"]; title: string; items: LinkTargetOption[] }> = [];
    if ((activeTab === "all" || activeTab === "page") && allowedTypes.includes("page")) {
      allGroups.push({ type: "page", title: "Pages", items: targets.pages });
    }
    if (!meta.isWebsite && (activeTab === "all" || activeTab === "category") && allowedTypes.includes("category")) {
      allGroups.push({ type: "category", title: "Categories", items: targets.categories });
    }
    if (!meta.isWebsite && (activeTab === "all" || activeTab === "product") && allowedTypes.includes("product")) {
      allGroups.push({ type: "product", title: "Products", items: targets.products });
    }
    if (meta.hasBlog && (activeTab === "all" || activeTab === "post") && allowedTypes.includes("post")) {
      allGroups.push({ type: "post", title: "Blog posts", items: targets.posts });
    }
    return activeTab === "all" ? allGroups.filter((g) => g.items.length > 0) : allGroups;
  }, [activeTab, allowedTypes, meta.isWebsite, meta.hasBlog, targets]);

  const hasValue = Boolean(normalized.url);
  const displayLabel =
    normalized.label || builtInLinkLabel(normalized.url) || normalized.url || "";
  const effectivePlaceholder =
    placeholder ||
    (meta.isWebsite
      ? "Choose a website page or custom link"
      : "Choose a page, category, product, or custom link");

  const searchPlaceholder =
    activeTab === "all"
      ? meta.isWebsite
        ? "Search website pages or posts..."
        : "Search pages, categories, products..."
      : `Search ${TAB_LABELS[activeTab].toLowerCase()}...`;

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          data-testid="link-picker-trigger"
          className="flex min-h-[36px] w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-muted/40 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {hasValue ? (
              <TargetIcon type={normalized.type} className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <span className={displayLabel ? "truncate font-medium text-foreground" : "truncate text-muted-foreground"}>
              {displayLabel || effectivePlaceholder}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {hasValue && (
              <span className="rounded-full border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
                {LINK_TYPE_LABELS[normalized.type]}
              </span>
            )}
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </span>
        </button>

        {hasValue && !disabled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Clear link"
            className="h-9 w-9 shrink-0"
            onClick={() => emitSelection({ type: "custom", id: null, url: "" })}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      {open && !disabled && (
        <div
          data-testid="link-picker-popover"
          className="absolute left-0 right-0 z-50 mt-1.5 w-full rounded-lg border border-border bg-popover p-2.5 text-popover-foreground shadow-lg"
        >
          <div className="mb-2 flex flex-wrap gap-1 border-b border-border pb-2">
            {visibleTabs.map((tab) => {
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
                  className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {tab !== "all" && <TargetIcon type={tab} className="h-3 w-3 shrink-0" />}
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
                placeholder={meta.isWebsite ? "/pages/about or https://example.com" : "/collections/all or https://example.com"}
                className="h-9 text-xs"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplyCustom();
                  }
                }}
              />
              {customError && (
                <p className="text-xs text-destructive" role="alert">
                  {customError}
                </p>
              )}
              <div className="flex justify-end">
                <Button type="button" size="sm" className="h-8 text-xs" onClick={handleApplyCustom}>
                  Use this link
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 pr-0.5">
                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Loading...
                  </div>
                ) : groups.length === 0 || groups.every((g) => g.items.length === 0) ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No matching live links found.
                  </p>
                ) : (
                  groups.map((group) => (
                    <div key={group.type} className="space-y-0.5">
                      {activeTab === "all" && (
                        <p className="px-2 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {group.title}
                        </p>
                      )}
                      <ul className="space-y-0.5">
                        {group.items.map((item) => {
                          const isCurrent =
                            (item.fixed && normalized.url === item.href) ||
                            (!item.fixed && normalized.type === item.type && normalized.id === item.id);
                          return (
                            <li key={`${item.type}:${item.id}`}>
                              <button
                                type="button"
                                onClick={() => pickOption(item)}
                                className={`flex min-h-[34px] w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted ${
                                  isCurrent ? "bg-muted font-medium" : ""
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  <TargetIcon type={item.type} className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                  <span className="truncate font-medium text-foreground">{item.label}</span>
                                </span>
                                {item.subtitle && (
                                  <span className="hidden sm:inline shrink-0 max-w-[45%] truncate text-[11px] text-muted-foreground">
                                    {item.subtitle}
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))
                )}
              </div>

              {allowedTypes.includes("custom") && (
                <div className="border-t border-border pt-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("custom")}
                    className="flex min-h-[32px] w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Enter a custom link</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
