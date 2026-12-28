"use client";

import { useEffect, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardTitle,
} from "@/components/ui/card";
import {
  Lock,
  Palette,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  AlertCircle,
  SlidersHorizontal,
} from "lucide-react";
import type { Store } from "@/types/database";
import { getAllThemes, resolveThemeCode } from "@/lib/themes/registry";
import type { ThemeDefinition } from "@/lib/themes/types";
import { getPlan, getThemeAccess, isHeadlessStore, isThemeShownForPlan, type ThemeAccess } from "@/lib/billing/plans";
import { DEFAULT_STALL_THEME_CATALOG, isCustomStallTheme, isVisibleInStallThemeShop } from "@/lib/stalls/themeShop";
import { readStallUpgrade } from "@/lib/stalls/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { buildStorefrontUrl } from "@/lib/stores/routing";
import { useCurrentHost } from "@/lib/stores/useCurrentHost";
import { clampPage, getPageCount, pageSlice } from "@/lib/themes/themePaging";
import { SitePageContentCard } from "@/components/dashboard/SitePageContentCard";

/** Eight cards fill two full rows of four at desktop width. */
const OTHER_THEMES_PER_PAGE = 8;

function readPageFromUrl(): number | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("page");
  if (raw === null) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export default function ThemePage() {
  const supabase = createClient();
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeThemeCode, setActiveThemeCode] = useState<string>("core");
  const [planSlug, setPlanSlug] = useState<string>("starter");
  const [isSiteMode, setIsSiteMode] = useState<boolean>(false);
  const [themeAccess, setThemeAccess] = useState<Record<string, ThemeAccess> | null>(null);
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [page, setPage] = useState<number>(1);

  const allThemes = getAllThemes();
  const currentHost = useCurrentHost();
  // A saved legacy code (e.g. "portfolio") is an alias of its theme, so compare the resolved code.
  const activeCode = resolveThemeCode(activeThemeCode);
  const activeDef = allThemes.find((t) => t.code === activeCode) ?? null;
  // The theme in use has its own card at the top, so the gallery only lists the others.
  // Only themes of the lane the plan opens are listed; other-lane themes are hidden, not locked.
  const headless = isHeadlessStore(store);
  // A store that was a stall keeps its old design in the list, so it can switch back.
  const hadStallTheme = readStallUpgrade(store)?.theme;
  const notActiveThemes = allThemes.filter((t) => t.code !== activeCode);
  const otherThemes = notActiveThemes.filter((t) => {
    if (t.code === hadStallTheme) return true;
    if (!isThemeShownForPlan(planSlug, t.code, t.websiteOnly, activeCode, headless)) return false;
    if (isCustomStallTheme(t.code)) {
      const offer = DEFAULT_STALL_THEME_CATALOG[t.code.toLowerCase().trim()];
      return offer ? isVisibleInStallThemeShop(offer, store?.id) : false;
    }
    return true;
  });
  const pageCount = getPageCount(otherThemes.length, OTHER_THEMES_PER_PAGE);
  const currentPage = clampPage(page, otherThemes.length, OTHER_THEMES_PER_PAGE);
  const visibleThemes = pageSlice(otherThemes, currentPage, OTHER_THEMES_PER_PAGE);

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: storeData } = await supabase
        .from("stores")
        .select("*")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!storeData) {
        setLoading(false);
        return;
      }
      setStore(storeData as Store);

      const [brandingRes, entRes, accessRes] = await Promise.all([
        fetch(`/api/dashboard/stores/${storeData.id}/branding`),
        fetch(`/api/dashboard/stores/${storeData.id}/entitlements`),
        fetch("/api/dashboard/store/theme").catch(() => null),
      ]);

      if (accessRes?.ok) {
        const accessData = await accessRes.json().catch(() => null);
        if (accessData?.themes && typeof accessData.themes === "object") {
          setThemeAccess(accessData.themes as Record<string, ThemeAccess>);
        }
      }

      if (brandingRes.ok) {
        const brandingData = await brandingRes.json();
        setActiveThemeCode(brandingData.themeCode || "core");
        if (typeof brandingData.isSiteMode === "boolean") {
          setIsSiteMode(brandingData.isSiteMode);
        }
      }

      if (entRes.ok) {
        const entData = await entRes.json();
        setPlanSlug(entData.planSlug || "starter");
        setIsSiteMode((prev) => prev || isSiteModeStore(storeData as Record<string, unknown>, { planName: entData.planSlug }));
      } else {
        setPlanSlug(getPlan(storeData.current_plan_name).name);
        setIsSiteMode(isSiteModeStore(storeData as Record<string, unknown>));
      }

      setLoading(false);
    }
    init();
  }, [supabase]);

  // Page from the URL (?page=N) on load and on back/forward.
  useEffect(() => {
    const fromUrl = readPageFromUrl();
    if (fromUrl !== null) setPage(fromUrl);
    const onPop = () => {
      const p = readPageFromUrl();
      setPage(p ?? 1);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const changePage = (next: number) => {
    const target = clampPage(next, otherThemes.length, OTHER_THEMES_PER_PAGE);
    setPage(target);
    const url = new URL(window.location.href);
    url.searchParams.set("page", String(target));
    window.history.pushState(null, "", url.toString());
  };

  const handleSelectTheme = async (themeCode: string) => {
    if (!store) return;
    setSavingCode(themeCode);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/dashboard/store/theme", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeCode, storeId: store.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({
          type: "error",
          text: data.error || "Could not switch theme.",
        });
      } else {
        setActiveThemeCode(data.themeCode);
        setStatusMessage({
          type: "success",
          text: `Theme updated! Your live ${isSiteMode ? "website" : "store"} now uses the new layout.`,
        });
      }
    } catch {
      setStatusMessage({
        type: "error",
        text: "Network error while updating theme.",
      });
    } finally {
      setSavingCode(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="mb-2 h-9 w-48" />
        <Skeleton className="h-5 w-72" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      </div>
    );
  }

  const customDomain = (store as { custom_domain?: string | null } | null)?.custom_domain;
  const liveStoreUrl = buildStorefrontUrl({
    subdomain: store?.subdomain,
    customDomain,
    currentHost,
  });

  return (
    <div className="space-y-6 pb-24 lg:pb-8">
      <div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Theme &amp; Design</h1>
          <p className="text-muted-foreground">
            {isSiteMode ? "Switch your website theme anytime without losing your pages or projects." : "Switch your storefront theme anytime without losing products or orders."}
          </p>
        </div>
      </div>

      {statusMessage && (
        <Card
          className={
            statusMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50/60"
              : "border-red-200 bg-red-50/60"
          }
        >
          <CardContent className="flex items-center gap-3 py-3">
            {statusMessage.type === "success" ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
            ) : (
              <AlertCircle className="h-5 w-5 text-red-700 shrink-0" />
            )}
            <p className="text-sm font-medium">{statusMessage.text}</p>
          </CardContent>
        </Card>
      )}

      {activeDef && (
        <Card data-testid="your-theme-card" className="overflow-hidden">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5">
            <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg border bg-muted sm:w-44">
              <img
                src={activeDef.thumbnail || `/themes/${activeDef.code}/preview-thumb.webp`}
                alt={`${activeDef.name} theme preview`}
                loading="eager"
                decoding="async"
                width={640}
                height={400}
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Your theme</p>
              <h2 className="truncate text-xl font-semibold">{activeDef.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Change colours, fonts, words and pictures.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {store && (
                <Button asChild data-testid="customize-sections-cta">
                  <Link href="/dashboard/theme/editor">
                    <SlidersHorizontal className="mr-2 h-4 w-4" />
                    Customise
                  </Link>
                </Button>
              )}
              {liveStoreUrl && (
                <Button asChild variant="outline">
                  <a href={liveStoreUrl} target="_blank" rel="noopener noreferrer">
                    {isSiteMode ? "View website" : "View your store"}
                    <ExternalLink className="ml-2 h-4 w-4" />
                  </a>
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      <p className="text-sm text-muted-foreground">
        Your {isSiteMode ? "website" : "store"} name, logo and browser icon are in{" "}
        <Link href="/dashboard/settings/brand" className="font-medium text-foreground underline underline-offset-4">
          Settings, Brand and logo
        </Link>
        . Page text is in{" "}
        <Link href="/dashboard/pages" className="font-medium text-foreground underline underline-offset-4">
          Pages
        </Link>
        .
      </p>

      {/* Other themes */}
      <div>
        <h2 className="mb-4 text-lg font-semibold">Other themes</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="other-themes">
          {visibleThemes.map((theme: ThemeDefinition) => {
            // Server answer (templates.required_subscription_plans) first; local fallback rule if it failed.
            const access = theme.code === hadStallTheme ? { allowed: true, requiredPlan: null } : themeAccess?.[theme.code] ?? getThemeAccess(planSlug, theme.code, undefined, theme.websiteOnly, activeCode, headless);
            const isLocked = !access.allowed;
            const isSaving = savingCode === theme.code;
            const requiredPlanName = access.requiredPlan;
            const tierLabel = requiredPlanName ? requiredPlanName.replace(/ Store$/, "") : "Free";
            const previewSrc = theme.thumbnail || `/themes/${theme.code}/preview-thumb.webp`;

            return (
              <Card
                key={theme.code}
                className="flex flex-row overflow-hidden transition-all hover:shadow-sm sm:flex-col"
              >
                <div className="relative aspect-[4/3] w-28 shrink-0 bg-muted overflow-hidden border-r sm:w-full sm:border-r-0 sm:border-b">
                  <img
                    src={previewSrc}
                    alt={`${theme.name} theme preview`}
                    loading="lazy"
                    decoding="async"
                    width={640}
                    height={400}
                    className="h-full w-full object-cover object-top"
                  />
                </div>

                <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-sm flex items-center gap-1.5 min-w-0">
                      <Palette className="h-4 w-4 shrink-0" />
                      <span className="truncate">{theme.name}</span>
                    </CardTitle>
                    <Badge variant="secondary" className="shrink-0 text-[10px]">
                      {tierLabel}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap">
                    {theme.code !== "core" && (
                      <Button asChild variant="outline" size="sm" className="shrink-0 max-sm:w-full">
                        <a
                          href={`/theme-preview/${theme.code}?showcase=1`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Preview
                          <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}

                    {isLocked ? (
                      <Button asChild size="sm" className="flex-1 whitespace-nowrap">
                        <Link
                          href={`/dashboard/billing?plan=${encodeURIComponent(tierLabel.toLowerCase())}`}
                          aria-label={`Get the ${tierLabel} plan to use ${theme.name}`}
                        >
                          <Lock className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          Get {tierLabel}
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="flex-1 whitespace-nowrap"
                        disabled={isSaving || savingCode !== null}
                        onClick={() => handleSelectTheme(theme.code)}
                      >
                        {isSaving ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Activating...
                          </>
                        ) : (
                          "Activate Theme"
                        )}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {pageCount > 1 && (
          <nav
            aria-label="Theme pages"
            className="mt-5 flex items-center justify-center gap-1.5"
          >
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous page"
              disabled={currentPage <= 1}
              onClick={() => changePage(currentPage - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
              <Button
                key={n}
                variant={n === currentPage ? "default" : "outline"}
                size="icon"
                aria-label={`Page ${n}`}
                aria-current={n === currentPage ? "page" : undefined}
                onClick={() => changePage(n)}
              >
                {n}
              </Button>
            ))}
            <Button
              variant="outline"
              size="icon"
              aria-label="Next page"
              disabled={currentPage >= pageCount}
              onClick={() => changePage(currentPage + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </nav>
        )}
      </div>

      {/* Groundwork edits its home page in the visual editor; this old form would overwrite its layout. */}
      {store && isSiteMode && activeCode !== "groundwork" && (
        <SitePageContentCard
          storeId={store.id}
          storeName={store.name}
          sectionEditing={getPlan(planSlug).features.sectionEditing}
          allowHero={activeThemeCode !== "core"}
        />
      )}

    </div>
  );
}
