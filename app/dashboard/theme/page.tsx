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
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Lock,
  Palette,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import type { Store } from "@/types/database";
import { getAllThemes } from "@/lib/themes/registry";
import type { ThemeDefinition } from "@/lib/themes/types";
import { getPlan, canUseTheme } from "@/lib/billing/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { MerchantBrandingCard } from "@/components/dashboard/MerchantBrandingCard";
import { SitePageContentCard } from "@/components/dashboard/SitePageContentCard";

export default function ThemePage() {
  const supabase = createClient();
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeThemeCode, setActiveThemeCode] = useState<string>("core");
  const [planSlug, setPlanSlug] = useState<string>("starter");
  const [isSiteMode, setIsSiteMode] = useState<boolean>(false);
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const allThemes = getAllThemes();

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

      const [brandingRes, entRes] = await Promise.all([
        fetch(`/api/dashboard/stores/${storeData.id}/branding`),
        fetch(`/api/dashboard/stores/${storeData.id}/entitlements`),
      ]);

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
  const liveStoreUrl = customDomain
    ? `https://${customDomain}`
    : store?.subdomain
    ? `https://${store.subdomain}.pixeocommerce.com`
    : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Theme &amp; Design</h1>
          <p className="text-muted-foreground">
            Switch your storefront theme anytime without losing products or orders.
          </p>
        </div>
        {liveStoreUrl && (
          <Button asChild variant="outline">
            <a href={liveStoreUrl} target="_blank" rel="noopener noreferrer">
              Preview Live Store
              <ExternalLink className="ml-2 h-4 w-4" />
            </a>
          </Button>
        )}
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

      {/* Theme grid */}
      <div>
        <h2 className="mb-4 text-lg font-semibold">Available Themes</h2>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {allThemes.map((theme: ThemeDefinition) => {
            const isActive = activeThemeCode === theme.code;
            const isLocked = !canUseTheme(planSlug, theme.code);
            const isSaving = savingCode === theme.code;

            return (
              <Card
                key={theme.code}
                className={`flex flex-col justify-between transition-all ${
                  isActive ? "ring-2 ring-primary shadow-md" : "hover:shadow-sm"
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Palette className="h-4 w-4" />
                      {theme.name}
                    </CardTitle>
                    {isActive ? (
                      <Badge className="bg-green-100 text-green-800 border-green-200">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Active
                      </Badge>
                    ) : isLocked ? (
                      <Badge variant="outline" className="text-muted-foreground">
                        <Lock className="mr-1 h-3 w-3" />
                        {theme.minPlan}+
                      </Badge>
                    ) : (
                      <Badge variant="secondary">Ready</Badge>
                    )}
                  </div>
                  <CardDescription className="text-xs">
                    {theme.description || "A professional PixeoCommerce theme."}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Version</span>
                      <span className="font-mono">{theme.version}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Sections</span>
                      <span>{theme.editableSections.length}</span>
                    </div>
                  </div>

                  {isActive ? (
                    <Button disabled className="w-full" variant="secondary">
                      Currently Active
                    </Button>
                  ) : isLocked ? (
                    <Button asChild className="w-full" variant="outline">
                      <Link href="/dashboard/billing">
                        <Sparkles className="mr-2 h-4 w-4" />
                        Upgrade to {theme.minPlan}
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      className="w-full"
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
                </CardContent>
              </Card>
            );
          })}
        </div>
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
                </div>
              </CardContent>
            </Card>
          </div>
        );
      })()}
    </div>
  );
}
