"use client";

import { useEffect, useState } from "react";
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
  Sparkles,
  AlertCircle,
  SlidersHorizontal,
} from "lucide-react";
import type { Store } from "@/types/database";
import { getAllThemes } from "@/lib/themes/registry";
import type { ThemeDefinition } from "@/lib/themes/types";
import { getPlan, getThemeAccess, type ThemeAccess } from "@/lib/billing/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { buildStorefrontUrl } from "@/lib/stores/routing";
import { useCurrentHost } from "@/lib/stores/useCurrentHost";
import {
  THEMES_PER_PAGE,
  clampPage,
  getPageCount,
  pageForCode,
  pageSlice,
} from "@/lib/themes/themePaging";
import { MerchantBrandingCard } from "@/components/dashboard/MerchantBrandingCard";
import { SitePageContentCard } from "@/components/dashboard/SitePageContentCard";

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
  const themeCodes = allThemes.map((t) => t.code);
  const pageCount = getPageCount(allThemes.length, THEMES_PER_PAGE);
  const currentPage = clampPage(page, allThemes.length, THEMES_PER_PAGE);
  const visibleThemes = pageSlice(allThemes, currentPage, THEMES_PER_PAGE);

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: storeData } = await supabase
        .from("stores")
        .select("*")
        .eq("owner_id", user.id)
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
    if (fromUrl !== null) setPage(clampPage(fromUrl, allThemes.length, THEMES_PER_PAGE));
    const onPop = () => {
      const p = readPageFromUrl();
      setPage(clampPage(p ?? 1, allThemes.length, THEMES_PER_PAGE));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [allThemes.length]);

  // Open on the page that holds the active theme, unless the URL already names a page.
  useEffect(() => {
    if (loading) return;
    if (readPageFromUrl() !== null) return;
    const target = pageForCode(themeCodes, activeThemeCode, THEMES_PER_PAGE);
    setPage(target);
    const url = new URL(window.location.href);
    url.searchParams.set("page", String(target));
    window.history.replaceState(null, "", url.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const changePage = (next: number) => {
    const target = clampPage(next, allThemes.length, THEMES_PER_PAGE);
    setPage(target);
    const url = new URL(window.location.href);
    url.searchParams.set("page", String(target));
    window.history.pushState(null, "", url.toString());
  };

  const handleSelectTheme = async (themeCode: string) => {
    setSavingCode(themeCode);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/dashboard/store/theme", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeCode }),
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
          text: "Theme updated! Your live storefront now uses the new layout.",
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
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Theme &amp; Design</h1>
          <p className="text-muted-foreground">
            Switch your storefront theme anytime without losing products or orders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {store && (
            <Button asChild data-testid="customize-sections-cta">
              <Link href="/dashboard/theme/editor">
                <SlidersHorizontal className="mr-2 h-4 w-4" />
                Customise sections
              </Link>
            </Button>
          )}
          {liveStoreUrl && (
            <Button asChild variant="outline">
              <a href={liveStoreUrl} target="_blank" rel="noopener noreferrer">
                Preview Live Store
                <ExternalLink className="ml-2 h-4 w-4" />
              </a>
            </Button>
          )}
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

      <p className="text-sm text-muted-foreground">
        Looking for your logo and colours? They are now in{" "}
        <Link href="/dashboard/settings/brand" className="font-medium text-foreground underline underline-offset-4">
          Settings, Brand and logo
        </Link>
        . Page text is in{" "}
        <Link href="/dashboard/pages" className="font-medium text-foreground underline underline-offset-4">
          Pages
        </Link>
        .
      </p>
      {/* Theme grid: 5 per page */}
      <div>
        <h2 className="mb-4 text-lg font-semibold">Available Themes</h2>
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          {visibleThemes.map((theme: ThemeDefinition) => {
            const isActive = activeThemeCode === theme.code;
            // Server answer (templates.required_subscription_plans) first; local fallback rule if it failed.
            const access = themeAccess?.[theme.code] ?? getThemeAccess(planSlug, theme.code);
            const isLocked = !access.allowed;
            const isSaving = savingCode === theme.code;
            const requiredPlanName = access.requiredPlan;
            const tierLabel = requiredPlanName ? requiredPlanName.replace(/ Store$/, "") : "Free";
            const previewSrc = theme.thumbnail || `/themes/${theme.code}/preview.png`;

            return (
              <Card
                key={theme.code}
                className={`flex flex-row overflow-hidden transition-all sm:flex-col ${
                  isActive ? "ring-2 ring-primary shadow-md" : "hover:shadow-sm"
                }`}
              >
                <div className="relative aspect-[4/3] w-28 shrink-0 bg-muted overflow-hidden border-r sm:w-full sm:border-r-0 sm:border-b">
                  <img
                    src={previewSrc}
                    alt={`${theme.name} theme preview`}
                    className="h-full w-full object-cover object-top"
                  />
                  {(isActive || isLocked) && (
                    <div className="absolute top-2 left-2 flex items-center gap-1">
                      {isActive && (
                        <Badge className="bg-green-100 text-green-800 border-green-200">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Active
                        </Badge>
                      )}
                      {!isActive && isLocked && (
                        <Badge
                          variant="outline"
                          className="border-amber-300 bg-amber-50/95 text-amber-800 backdrop-blur-sm"
                        >
                          <Lock className="mr-1 h-3 w-3" />
                          Upgrade
                        </Badge>
                      )}
                    </div>
                  )}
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

                  <div className="flex flex-wrap items-center gap-2">
                    {theme.code !== "core" && (
                      <Button asChild variant="outline" size="sm" className="shrink-0">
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

                    {isActive ? (
                      <Button disabled size="sm" className="flex-1" variant="secondary">
                        Currently Active
                      </Button>
                    ) : isLocked ? (
                      <Button asChild size="sm" className="flex-1">
                        <Link href="/dashboard/billing">
                          <Sparkles className="mr-2 h-4 w-4" />
                          Upgrade
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="flex-1"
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

      {/* Current theme detail */}
      {(() => {
        const activeDef = allThemes.find((t) => t.code === activeThemeCode);
        if (!activeDef) return null;
        return (
          <div>
            <h2 className="mb-4 text-lg font-semibold">
              Active Theme Details: {activeDef.name}
            </h2>
            <Card>
              <CardContent className="py-6">
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">{activeDef.description}</p>
                  {activeDef.editableTokens && activeDef.editableTokens.length > 0 && (
                    <div>
                      <p className="text-xs font-medium mb-2">Design Tokens</p>
                      <div className="flex flex-wrap gap-2">
                        {activeDef.editableTokens.map((t) => (
                          <Badge key={t.key} variant="outline" className="text-[10px]">
                            {t.label}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-medium mb-2">Editable Sections</p>
                    <div className="flex flex-wrap gap-2">
                      {activeDef.editableSections.map((s) => (
                        <Badge key={s.id} variant="outline" className="text-[10px]">
                          {s.label}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                    <p className="text-xs text-muted-foreground">
                      Edit text, upload images, toggle visibility, and reorder homepage sections.
                    </p>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/dashboard/theme/editor">
                        <SlidersHorizontal className="mr-2 h-3.5 w-3.5" />
                        Customise sections
                      </Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        );
      })()}

      {store && isSiteMode && (
        <SitePageContentCard
          storeId={store.id}
          storeName={store.name}
          sectionEditing={getPlan(planSlug).features.sectionEditing}
          allowHero={activeThemeCode !== "core"}
        />
      )}

      {store && (
        <MerchantBrandingCard
          key={activeThemeCode}
          storeId={store.id}
          storeName={store.name}
          allowCustomColors={getPlan(planSlug).features.themeCustomization}
        />
      )}

    </div>
  );
}
