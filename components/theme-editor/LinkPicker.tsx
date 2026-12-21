"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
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
  isSafeCustomLinkInput,
  LINK_TYPE_LABELS,
  normalizeLinkValue,
  resolveLinkPickerConfig,
  type LinkTargetType,
  type StructuredLinkValue,
} from "@/lib/themes/linkValue";

export interface LinkTargetOption {
  type: "page" | "category" | "product" | "post";
  id: string;
  label: string;
  href: string;
  subtitle?: string;
  hint?: string;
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
  /** Synchronous hint from the editor so stalls never flash a Pages/Custom UI while loading. */
  isStall?: boolean;
}

type PickerTab = "all" | LinkTargetType;

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

const DEFAULT_TYPES: LinkTargetType[] = ["page", "category", "product", "post", "custom"];

const TAB_LABELS: Record<PickerTab, string> = {
  all: "All",
  page: "Pages",
  category: "Categories",
  product: "Products",
  post: "Blog posts",
  custom: "Custom link",
};

const EMPTY_TAB_MESSAGES: Record<PickerTab, { empty: string; noMatch: string }> = {
  all: { empty: "No live links available yet.", noMatch: "No matching live links found." },
  page: { empty: "No pages yet", noMatch: "No matching pages" },
  category: { empty: "No categories yet", noMatch: "No matching categories" },
  product: { empty: "No products yet", noMatch: "No matching products" },
  post: { empty: "No blog posts yet", noMatch: "No matching blog posts" },
  custom: { empty: "Enter a custom link", noMatch: "Enter a custom link" },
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
  isStall: isStallProp = false,
}: LinkPickerProps) {
  const normalized = useMemo(() => normalizeLinkValue(value), [value]);
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PickerTab>("all");
  const [query, setQuery] = useState("");
  const [customUrl, setCustomUrl] = useState(normalized.url);
  const [customError, setCustomError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const [showTypePill, setShowTypePill] = useState(true);
  const [meta, setMeta] = useState<{ isWebsite: boolean; isStall: boolean; hasBlog: boolean }>({
    isWebsite: false,
    isStall: isStallProp,
    hasBlog: false,
  });
  const [targets, setTargets] = useState<{
    pages: LinkTargetOption[];
    categories: LinkTargetOption[];
    products: LinkTargetOption[];
    posts: LinkTargetOption[];
  }>({ pages: [], categories: [], products: [], posts: [] });
  const [checkedTarget, setCheckedTarget] = useState<{
    href: string;
    found: boolean;
    target?: LinkTargetOption;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCustomUrl(normalized.url);
  }, [normalized.url]);

  useEffect(() => {
    const el = triggerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const sync = () => setShowTypePill(el.clientWidth >= 210);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 6;
    const maxW = vw - margin * 2;
    const minW = vw < 500 ? maxW : 332;
    const width = Math.min(Math.max(rect.width, minW), maxW);
    const left = Math.max(margin, Math.min(rect.left, vw - width - margin));

    const spaceBelow = vh - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const idealMaxHeight = 460;

    if (spaceBelow >= 240 || spaceBelow >= spaceAbove) {
      const top = Math.max(margin, rect.bottom + gap);
      const maxHeight = Math.max(180, Math.min(idealMaxHeight, vh - top - margin));
      setCoords({ top, left, width, maxHeight });
    } else {
      const bottom = Math.max(margin, vh - rect.top + gap);
      const maxHeight = Math.max(180, Math.min(idealMaxHeight, vh - bottom - margin));
      setCoords({ bottom, left, width, maxHeight });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleScrollOrResize = (event: Event) => {
      if (event.type === "scroll" && popoverRef.current?.contains(event.target as Node)) {
        return;
      }
      updatePosition();
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [open, updatePosition]);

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
        if (
          (meta.isStall || isStallProp) &&
          !query.trim() &&
          activeTab === "all" &&
          (normalized.type === "category" || normalized.type === "product") &&
          normalized.url
        ) {
          params.set("checkType", normalized.type);
          if (normalized.id) params.set("checkId", normalized.id);
          params.set("checkHref", normalized.url);
        }
        const res = await fetch(
          `/api/dashboard/stores/${encodeURIComponent(storeId)}/link-targets?${params.toString()}`,
          { signal: controller.signal, cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          isWebsite?: boolean;
          isStall?: boolean;
          hasBlog?: boolean;
          pages?: LinkTargetOption[];
          categories?: LinkTargetOption[];
          products?: LinkTargetOption[];
          posts?: LinkTargetOption[];
          checkedTarget?: { found: boolean; target?: LinkTargetOption } | null;
        };
        setMeta({
          isWebsite: Boolean(data.isWebsite),
          isStall: Boolean(data.isStall ?? isStallProp),
          hasBlog: Boolean(data.hasBlog),
        });
        setTargets((prev) => ({
          pages: data.pages ?? prev.pages,
          categories: data.categories ?? prev.categories,
          products: data.products ?? prev.products,
          posts: data.posts ?? prev.posts,
        }));
        if (data.checkedTarget !== undefined && data.checkedTarget !== null) {
          setCheckedTarget({
            href: normalized.url,
            found: data.checkedTarget.found,
            target: data.checkedTarget.target,
          });
        }
        setHasLoaded(true);
      } catch {
        // Ignore aborts
      } finally {
        setLoading(false);
      }
    }, 120);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, storeId, activeTab, query, isStallProp, meta.isStall, normalized.id, normalized.type, normalized.url]);

  const isStall = meta.isStall || isStallProp;
  const pickerConfig = useMemo(
    () =>
      resolveLinkPickerConfig({
        isStall,
        isWebsite: meta.isWebsite,
        hasBlog: meta.hasBlog,
        allowedTypes,
      }),
    [isStall, meta.isWebsite, meta.hasBlog, allowedTypes]
  );

  const visibleTabs = pickerConfig.visibleTabs;

  useEffect(() => {
    if (!visibleTabs.includes(activeTab)) {
      setActiveTab(visibleTabs[0] ?? "custom");
    }
  }, [visibleTabs, activeTab]);

  const emitSelection = useCallback(
    (next: StructuredLinkValue) => {
      if (valueMode === "structured") {
        onChange(next);
      } else {
        onChange(next.url);
      }
      setOpen(false);
    },
    [onChange, valueMode]
  );

  const handleApplyCustom = () => {
    const trimmed = customUrl.trim();
    if (!isSafeCustomLinkInput(trimmed)) {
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

  const pickOption = useCallback(
    (item: LinkTargetOption) => {
      emitSelection(
        item.fixed
          ? { type: "page", id: null, url: item.href, label: item.label }
          : { type: item.type, id: item.id, url: item.href, label: item.label }
      );
    },
    [emitSelection]
  );

  const groups = useMemo(() => {
    const allGroups: Array<{ type: LinkTargetOption["type"]; title: string; items: LinkTargetOption[] }> = [];
    if (isStall) {
      if (activeTab === "all" && targets.pages.length > 0) {
        allGroups.push({ type: "page", title: "All products", items: targets.pages });
      }
      if ((activeTab === "all" || activeTab === "category") && allowedTypes.includes("category")) {
        allGroups.push({ type: "category", title: "Categories", items: targets.categories });
      }
      if ((activeTab === "all" || activeTab === "product") && allowedTypes.includes("product")) {
        allGroups.push({ type: "product", title: "Products", items: targets.products });
      }
      return activeTab === "all" ? allGroups.filter((g) => g.items.length > 0) : allGroups;
    }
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
  }, [isStall, activeTab, allowedTypes, meta.isWebsite, meta.hasBlog, targets]);

  const flatItems = useMemo(
    () => groups.flatMap((g) => g.items),
    [groups]
  );

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [activeTab, query, open]);

  const handleListKeyDown = (event: React.KeyboardEvent) => {
    if (flatItems.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % flatItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1));
    } else if (event.key === "Enter" && highlightedIndex >= 0 && highlightedIndex < flatItems.length) {
      event.preventDefault();
      pickOption(flatItems[highlightedIndex]);
    }
  };

  useEffect(() => {
    if (highlightedIndex < 0 || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-link-option-index="${highlightedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex]);

  const hasValue = Boolean(normalized.url);
  const matchedLoadedTarget = useMemo(() => {
    if (!normalized.url) return null;
    const urlLower = normalized.url.trim().toLowerCase();
    const pool = [...targets.pages, ...targets.categories, ...targets.products, ...targets.posts];
    if (normalized.id) {
      const byId = pool.find((item) => item.type === normalized.type && item.id === normalized.id);
      if (byId) return byId;
    }
    return pool.find((item) => item.href.trim().toLowerCase() === urlLower) ?? null;
  }, [normalized.id, normalized.type, normalized.url, targets]);

  const effectiveType: LinkTargetType = matchedLoadedTarget
    ? matchedLoadedTarget.type
    : checkedTarget?.href === normalized.url && checkedTarget.target
      ? checkedTarget.target.type
      : normalized.type;
  const displayLabel =
    matchedLoadedTarget?.label ||
    (checkedTarget?.href === normalized.url ? checkedTarget.target?.label : undefined) ||
    normalized.label ||
    builtInLinkLabel(normalized.url) ||
    normalized.url ||
    "";
  const effectivePlaceholder = placeholder || pickerConfig.placeholder;

  const searchPlaceholder =
    activeTab === "all"
      ? pickerConfig.allSearchPlaceholder
      : `Search ${TAB_LABELS[activeTab].toLowerCase()}...`;

  const isDeletedStallTarget =
    isStall &&
    hasLoaded &&
    !query.trim() &&
    activeTab === "all" &&
    (normalized.type === "category" || normalized.type === "product") &&
    Boolean(normalized.url) &&
    !matchedLoadedTarget &&
    checkedTarget?.href === normalized.url &&
    checkedTarget.found === false;

  const emptyMessage = query.trim()
    ? EMPTY_TAB_MESSAGES[activeTab].noMatch
    : EMPTY_TAB_MESSAGES[activeTab].empty;

  let runningIndex = -1;

  const popoverNode =
    open && !disabled && coords && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={popoverRef}
            data-testid="link-picker-popover"
            role="dialog"
            aria-label="Choose a link"
            style={{
              position: "fixed",
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
            }}
            className="pointer-events-auto z-[80] flex flex-col overflow-hidden rounded-lg border border-border bg-white text-foreground shadow-2xl ring-1 ring-black/10 dark:bg-zinc-950 dark:ring-white/15"
          >
            {/* Tabs header — never scrolls away */}
            <div className="shrink-0 border-b border-border bg-muted/30 px-2.5 py-2">
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="Link types">
                {visibleTabs.map((tab) => {
                  const isSelected = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => {
                        setActiveTab(tab);
                        setQuery("");
                        setCustomError(null);
                      }}
                      className={`inline-flex min-h-[26px] items-center gap-1 rounded-md px-2 py-1 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isSelected
                          ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                          : "font-medium text-foreground/80 hover:bg-accent hover:text-accent-foreground"
                      }`}
                    >
                      {tab !== "all" && <TargetIcon type={tab} className="h-3 w-3 shrink-0" />}
                      {TAB_LABELS[tab]}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeTab === "custom" ? (
              <div className="space-y-2.5 p-3">
                <Input
                  value={customUrl}
                  onChange={(e) => {
                    setCustomUrl(e.target.value);
                    setCustomError(null);
                  }}
                  placeholder={
                    meta.isWebsite
                      ? "/about or https://example.com"
                      : "/collections/all or https://example.com"
                  }
                  className="h-9 bg-background text-xs text-foreground placeholder:text-muted-foreground"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyCustom();
                    }
                  }}
                />
                {customError && (
                  <p className="text-xs font-medium text-destructive" role="alert">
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
              <>
                {/* Search input — always visible */}
                <div className="shrink-0 border-b border-border/70 px-2.5 py-2">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-foreground/60"
                      aria-hidden="true"
                    />
                    <Input
                      ref={searchInputRef}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={handleListKeyDown}
                      placeholder={searchPlaceholder}
                      aria-label={searchPlaceholder}
                      className="h-8 bg-background pl-8 text-xs text-foreground placeholder:text-muted-foreground"
                    />
                  </div>
                </div>

                {/* Scrollable list only */}
                <div
                  ref={listRef}
                  data-testid="link-picker-list"
                  className="min-h-0 flex-1 overflow-y-auto px-2 py-2 space-y-2.5"
                >
                  {loading && !hasLoaded ? (
                    <div className="flex items-center justify-center gap-2 py-5 text-xs font-medium text-foreground/70">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Loading...
                    </div>
                  ) : groups.length === 0 || groups.every((g) => g.items.length === 0) ? (
                    <p
                      data-testid="link-picker-empty"
                      className="py-5 text-center text-xs font-medium text-foreground/70"
                    >
                      {emptyMessage}
                    </p>
                  ) : (
                    groups.map((group) => (
                      <div key={group.type} className="space-y-1">
                        {activeTab === "all" && !(isStall && group.type === "page") && (
                          <p className="px-2 pt-0.5 text-[11px] font-semibold uppercase tracking-wider text-foreground/65">
                            {group.title}
                          </p>
                        )}
                        <ul className="space-y-0.5" role="listbox" aria-label={group.title}>
                          {group.items.map((item) => {
                            runningIndex += 1;
                            const itemIndex = runningIndex;
                            const isCurrent =
                              (item.fixed && normalized.url === item.href) ||
                              (!item.fixed && normalized.type === item.type && normalized.id === item.id);
                            const isHighlighted = highlightedIndex === itemIndex;
                            return (
                              <li key={`${item.type}:${item.id}`}>
                                <button
                                  type="button"
                                  role="option"
                                  aria-selected={isCurrent}
                                  data-link-option-index={itemIndex}
                                  onClick={() => pickOption(item)}
                                  onMouseEnter={() => setHighlightedIndex(itemIndex)}
                                  className={`flex min-h-[36px] w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${
                                    isCurrent
                                      ? "bg-primary/10 font-semibold text-foreground"
                                      : isHighlighted
                                        ? "bg-accent text-accent-foreground"
                                        : "text-foreground hover:bg-accent hover:text-accent-foreground"
                                  }`}
                                >
                                  <span className="flex min-w-0 flex-1 items-center gap-2">
                                    <TargetIcon
                                      type={item.type}
                                      className={`h-3.5 w-3.5 shrink-0 ${
                                        isCurrent ? "text-primary" : "text-foreground/70"
                                      }`}
                                    />
                                    <span className="truncate font-medium text-foreground">
                                      {item.label}
                                    </span>
                                    {item.hint && (
                                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                                        {item.hint}
                                      </span>
                                    )}
                                  </span>
                                  <span className="flex shrink-0 items-center gap-1.5 max-w-[48%]">
                                    {item.subtitle && (
                                      <span className="truncate text-[11px] text-foreground/65">
                                        {item.subtitle}
                                      </span>
                                    )}
                                    {isCurrent && (
                                      <Check
                                        className="h-3.5 w-3.5 shrink-0 text-primary"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))
                  )}
                </div>

                {/* Custom link footer — always visible (hidden on stalls) */}
                {pickerConfig.allowCustomFooter && (
                  <div className="shrink-0 border-t border-border bg-muted/20 px-2 py-1.5">
                    <button
                      type="button"
                      data-testid="link-picker-custom-footer"
                      onClick={() => setActiveTab("custom")}
                      className="flex min-h-[34px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <Globe className="h-3.5 w-3.5 shrink-0 text-foreground/75" aria-hidden="true" />
                      <span>Enter a custom link</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center gap-1.5">
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
          data-testid="link-picker-trigger"
          className="flex min-h-[36px] w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:border-foreground focus-visible:ring-0 focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--foreground))] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {hasValue ? (
              <TargetIcon type={effectiveType} className="h-3.5 w-3.5 shrink-0 text-foreground/75" />
            ) : (
              <Link2 className="h-3.5 w-3.5 shrink-0 text-foreground/70" aria-hidden="true" />
            )}
            <span className={displayLabel ? "truncate font-medium text-foreground" : "truncate text-muted-foreground"}>
              {displayLabel || effectivePlaceholder}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {hasValue && showTypePill && !isStall && (
              <span className="inline-flex rounded-full border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-none text-foreground/80">
                {LINK_TYPE_LABELS[effectiveType]}
              </span>
            )}
            <ChevronDown className="h-3.5 w-3.5 text-foreground/70" aria-hidden="true" />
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

      {isDeletedStallTarget && (
        <p className="mt-1 text-[11px] text-muted-foreground">
          This linked item or category was removed — links to All products (/shop).
        </p>
      )}
      {popoverNode}
    </div>
  );
}
