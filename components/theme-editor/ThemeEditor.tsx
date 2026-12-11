"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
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
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Eye,
  GripVertical,
  Image as ImageIcon,
  ListTree,
  Loader2,
  Lock,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";

import type { ThemeDefinition, ResolvedThemeConfig } from "@/lib/themes/types";
import { getAllThemes, getThemeByCode } from "@/lib/themes/registry";
import { buildDefaultThemeConfig } from "@/lib/themes/resolveThemeConfig";
import {
  isSectionReorderable,
  normalizeSectionOrder,
  orderThemeSections,
} from "@/lib/themes/sectionOrder";
import { canUseTheme } from "@/lib/billing/plans";
import { TokenFieldGroup, SectionFieldGroup } from "./ThemeFieldEditor";
import { ImageUploadField } from "./ImageUploadField";

export interface ThemeEditorProps {
  storeId: string;
  mode: "admin" | "merchant";
  configEndpoint: string;
  uploadEndpoint: string;
  backHref?: string;
  backLabel?: string;
  storeName?: string;
  allowThemeSwitch?: boolean;
  /** Compact embedded mode for tabs (e.g. StoreThemeEditorTab) */
  embedded?: boolean;
}

function encodeBase64Json(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

export function ThemeEditor({
  storeId,
  mode,
  configEndpoint,
  uploadEndpoint,
  backHref,
  backLabel,
  storeName: initialStoreName,
  allowThemeSwitch = true,
  embedded = false,
}: ThemeEditorProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [storeName, setStoreName] = useState(initialStoreName || "");
  const [subdomain, setSubdomain] = useState<string>("");
  const [planSlug, setPlanSlug] = useState<string>("starter");
  const [logoUrl, setLogoUrl] = useState<string>("");

  const [validationErrors, setValidationErrors] = useState<
    { path: string; message: string }[]
  >([]);

  const [themeCode, setThemeCode] = useState("core");
  const [themeDef, setThemeDef] = useState<ThemeDefinition | null>(null);
  const [tokens, setTokens] = useState<Record<string, unknown>>({});
  const [sections, setSections] = useState<Record<string, Record<string, unknown>>>({});
  const [sectionOrder, setSectionOrder] = useState<string[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [products, setProducts] = useState<
    { id: string; name: string; category_id?: string | null }[]
  >([]);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [draggedSectionId, setDraggedSectionId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);

  const allThemes = getAllThemes();

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch(configEndpoint);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.error || "Failed to load theme configuration.");
        return;
      }
      const data = await res.json();
      const code = data.themeCode || "core";
      setThemeCode(code);

      if (data.storeName) setStoreName(data.storeName);
      if (typeof data.subdomain === "string") setSubdomain(data.subdomain);
      if (typeof data.planSlug === "string") setPlanSlug(data.planSlug);
      if (typeof data.logoUrl === "string") setLogoUrl(data.logoUrl);
      if (Array.isArray(data.categories)) setCategories(data.categories);
      if (Array.isArray(data.products)) setProducts(data.products);

      const def =
        (data.themeDefinition as ThemeDefinition | null) ??
        getThemeByCode(code) ??
        null;
      setThemeDef(def);

      const resolved = data.resolvedConfig as ResolvedThemeConfig | null;
      if (resolved) {
        setTokens(resolved.tokens);
        setSections(resolved.sections);
      } else if (def) {
        const defaults = buildDefaultThemeConfig(def);
        setTokens(defaults.tokens);
        setSections(defaults.sections);
      }

      if (def) {
        setSectionOrder(normalizeSectionOrder(def, data.sectionOrder));
      } else {
        setSectionOrder([]);
      }
      setDirty(false);
    } catch (err) {
      console.error(err);
      toast.error("Error loading theme configuration.");
    } finally {
      setLoading(false);
    }
  }, [configEndpoint]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const orderedSections = useMemo(() => {
    if (!themeDef) return [];
    return orderThemeSections(themeDef, sectionOrder);
  }, [themeDef, sectionOrder]);

  const reorderableIds = useMemo(
    () => orderedSections.filter(isSectionReorderable).map((s) => s.id),
    [orderedSections]
  );

  const computedPreviewUrl = useMemo(() => {
    try {
      const params = new URLSearchParams();
      params.set("tokens", encodeBase64Json(tokens));
      params.set("sections", encodeBase64Json(sections));
      if (sectionOrder.length > 0) {
        params.set("order", encodeBase64Json(sectionOrder));
      }
      if (logoUrl.trim()) {
        params.set("logoUrl", logoUrl.trim());
      }
      if (subdomain) {
        params.set("store", subdomain);
      }
      return `/theme-preview/${encodeURIComponent(themeCode)}?${params.toString()}`;
    } catch {
      return `/theme-preview/${encodeURIComponent(themeCode)}`;
    }
  }, [themeCode, tokens, sections, sectionOrder, logoUrl, subdomain]);

  const [previewUrl, setPreviewUrl] = useState(computedPreviewUrl);
  useEffect(() => {
    const timer = window.setTimeout(() => setPreviewUrl(computedPreviewUrl), 400);
    return () => window.clearTimeout(timer);
  }, [computedPreviewUrl]);

  function handleThemeSwitch(newCode: string) {
    if (mode === "merchant" && !canUseTheme(planSlug, newCode)) {
      const lockedDef = getThemeByCode(newCode);
      toast.error(
        `The ${lockedDef?.name || newCode} theme requires ${lockedDef?.minPlan || "a higher plan"}.`
      );
      return;
    }
    setThemeCode(newCode);
    const def = getThemeByCode(newCode) || null;
    setThemeDef(def);
    setValidationErrors([]);
    setSaved(false);
    setDirty(true);

    if (def) {
      const defaults = buildDefaultThemeConfig(def);
      setTokens(defaults.tokens);
      setSections(defaults.sections);
      setSectionOrder(normalizeSectionOrder(def));
    } else {
      setTokens({});
      setSections({});
      setSectionOrder([]);
    }
  }

  function updateToken(key: string, value: unknown) {
    setTokens((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
    setDirty(true);
    setValidationErrors([]);
  }

  function updateSectionField(sectionId: string, key: string, value: unknown) {
    setSections((prev) => ({
      ...prev,
      [sectionId]: { ...(prev[sectionId] || {}), [key]: value },
    }));
    setSaved(false);
    setDirty(true);
    setValidationErrors([]);
  }

  function handleLogoChange(nextUrl: string) {
    setLogoUrl(nextUrl);
    setSaved(false);
    setDirty(true);
    setValidationErrors([]);
  }

  function handleResetSection(sectionId: string) {
    if (!themeDef) return;
    const defaults = buildDefaultThemeConfig(themeDef);
    const defaultSection = defaults.sections[sectionId];
    if (!defaultSection) return;
    setSections((prev) => ({
      ...prev,
      [sectionId]: { ...defaultSection },
    }));
    setSaved(false);
    setDirty(true);
    setValidationErrors([]);
    const label =
      themeDef.editableSections.find((s) => s.id === sectionId)?.label || sectionId;
    toast.success(`Reset "${label}" to default. Click Save Changes to publish.`);
  }

  function moveBodySection(fromId: string, toId: string) {
    if (!themeDef || fromId === toId) return;
    const currentBody = [...reorderableIds];
    const fromIdx = currentBody.indexOf(fromId);
    const toIdx = currentBody.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = currentBody.splice(fromIdx, 1);
    currentBody.splice(toIdx, 0, moved);
    setSectionOrder(normalizeSectionOrder(themeDef, currentBody));
    setSaved(false);
    setDirty(true);
  }

  function shiftBodySection(sectionId: string, delta: -1 | 1) {
    if (!themeDef) return;
    const currentBody = [...reorderableIds];
    const idx = currentBody.indexOf(sectionId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= currentBody.length) return;
    const [moved] = currentBody.splice(idx, 1);
    currentBody.splice(targetIdx, 0, moved);
    setSectionOrder(normalizeSectionOrder(themeDef, currentBody));
    setSaved(false);
    setDirty(true);
  }

  async function handleSave() {
    setSaving(true);
    setValidationErrors([]);
    try {
      const res = await fetch(configEndpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          themeCode,
          tokens,
          sections,
          sectionOrder,
          logoUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 422 && Array.isArray(data.details)) {
        setValidationErrors(data.details);
        toast.error(`Validation failed: ${data.details.length} issue(s) found.`);
        return;
      }

      if (!res.ok) {
        toast.error(data.error || "Failed to save theme configuration.");
        return;
      }

      setSaved(true);
      setDirty(false);
      toast.success("Theme configuration saved.");
      window.setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error(err);
      toast.error("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className={embedded ? "space-y-6" : "max-w-5xl mx-auto p-4 sm:p-6 space-y-6"}>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? "space-y-8 animate-in fade-in duration-300"
          : "max-w-5xl mx-auto space-y-6 sm:space-y-8 animate-in fade-in duration-300"
      }
      data-testid="shared-theme-editor"
      data-editor-mode={mode}
      data-store-id={storeId}
    >
      {/* Sticky Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10 bg-background/95 backdrop-blur py-3 border-b">
        <div className="flex items-center gap-3 min-w-0">
          {!embedded && backHref && (
            <Button variant="ghost" size="icon" asChild className="shrink-0">
              <Link href={backHref} aria-label={backLabel || "Back"}>
                <ArrowLeft className="h-5 w-5" />
              </Link>
            </Button>
          )}
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2 truncate">
              <Palette className="h-5 w-5 shrink-0 text-primary" />
              <span className="truncate">Theme Section Editor</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground truncate">
              {storeName ? `${storeName} · ` : ""}
              {mode === "admin" ? "Admin override access" : "Customise sections, imagery, and layout"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {dirty && !saving && (
            <Badge variant="outline" className="text-[11px] hidden sm:inline-flex">
              Unsaved changes
            </Badge>
          )}
          <Button onClick={handleSave} disabled={saving} data-testid="theme-editor-save">
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving…
              </>
            ) : saved ? (
              <>
                <Check className="mr-2 h-4 w-4" /> Saved
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" /> Save Changes
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Validation Errors */}
      {validationErrors.length > 0 && (
        <Card className="border-red-200 bg-red-50/40">
          <CardContent className="py-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-red-900">
                  Validation errors ({validationErrors.length})
                </p>
                {validationErrors.map((e, i) => (
                  <p key={i} className="text-xs text-red-700">
                    <code className="font-mono">{e.path}</code>: {e.message}
                  </p>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active Theme + Store Logo (single source of truth) */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Active Theme</CardTitle>
            <CardDescription>
              {allowThemeSwitch
                ? mode === "merchant"
                  ? "Switch between themes included in your plan"
                  : "Switch theme or edit the current theme's fields"
                : "Editing the store's currently active theme"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {allowThemeSwitch ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <Select value={themeCode} onValueChange={handleThemeSwitch}>
                  <SelectTrigger className="w-full sm:w-[260px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allThemes.map((t) => {
                      const locked =
                        mode === "merchant" && !canUseTheme(planSlug, t.code);
                      return (
                        <SelectItem key={t.code} value={t.code} disabled={locked}>
                          <span className="flex items-center gap-1.5">
                            {locked && <Lock className="h-3 w-3 text-muted-foreground" />}
                            <span>
                              {t.name} (v{t.version})
                            </span>
                            {locked && (
                              <span className="text-[10px] text-muted-foreground">
                                · {t.minPlan || "Upgrade"}
                              </span>
                            )}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <Badge variant="outline" className="font-mono">
                  {themeCode}
                </Badge>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <Badge variant="outline" className="font-mono">
                  {themeCode}
                </Badge>
                <span className="text-sm font-medium">
                  {themeDef?.name || themeCode}
                </span>
              </div>
            )}
            {themeDef?.description && (
              <p className="text-xs text-muted-foreground">{themeDef.description}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-primary" />
              Store Logo
            </CardTitle>
            <CardDescription>
              Used in your header and footer. Synced with Store Branding.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ImageUploadField
              value={logoUrl}
              onChange={handleLogoChange}
              uploadEndpoint={uploadEndpoint}
              fieldKey="logo"
              sectionId="brand"
              label="Store Logo"
              preset="logo"
              compact={true}
            />
          </CardContent>
        </Card>
      </div>

      {!themeDef ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm text-muted-foreground">
              No schema definition found for theme <strong>{themeCode}</strong>.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Design Tokens */}
          {themeDef.editableTokens && themeDef.editableTokens.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Palette className="h-4 w-4 text-primary" />
                  Design Tokens
                </CardTitle>
                <CardDescription>
                  Global colours, typography, and site-wide variables
                </CardDescription>
              </CardHeader>
              <CardContent>
                <TokenFieldGroup
                  tokens={themeDef.editableTokens}
                  values={tokens}
                  products={products}
                  uploadEndpoint={uploadEndpoint}
                  onChange={updateToken}
                />
              </CardContent>
            </Card>
          )}

          <Separator />

          {/* Sections with drag-to-reorder */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <ListTree className="h-4 w-4 text-primary" />
                  Sections
                </h2>
                <p className="text-xs text-muted-foreground">
                  Drag body sections (or use the arrows) to change homepage order. Header and footer stay fixed.
                </p>
              </div>
              <Badge variant="secondary" className="text-xs">
                {orderedSections.length} sections
              </Badge>
            </div>

            <Accordion type="multiple" className="space-y-2.5">
              {orderedSections.map((section) => {
                const sectionValues = sections[section.id] || {};
                const isEnabled =
                  sectionValues.enabled !== undefined
                    ? Boolean(sectionValues.enabled)
                    : section.defaultEnabled !== false;
                const showToggle = section.supportsToggle !== false;
                const canReorder = isSectionReorderable(section);
                const bodyIndex = canReorder ? reorderableIds.indexOf(section.id) : -1;
                const isFirstBody = bodyIndex === 0;
                const isLastBody =
                  bodyIndex !== -1 && bodyIndex === reorderableIds.length - 1;
                const isDropTarget =
                  dragOverSectionId === section.id && draggedSectionId !== section.id;

                return (
                  <AccordionItem
                    key={section.id}
                    value={section.id}
                    data-testid={`theme-section-${section.id}`}
                    draggable={canReorder}
                    onDragStart={(e) => {
                      if (!canReorder) return;
                      setDraggedSectionId(section.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", section.id);
                    }}
                    onDragOver={(e) => {
                      if (!canReorder || !draggedSectionId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dragOverSectionId !== section.id) {
                        setDragOverSectionId(section.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverSectionId === section.id) {
                        setDragOverSectionId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const sourceId =
                        draggedSectionId || e.dataTransfer.getData("text/plain");
                      setDraggedSectionId(null);
                      setDragOverSectionId(null);
                      if (canReorder && sourceId && sourceId !== section.id) {
                        moveBodySection(sourceId, section.id);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedSectionId(null);
                      setDragOverSectionId(null);
                    }}
                    className={`border rounded-xl bg-card overflow-hidden transition-all ${
                      isDropTarget ? "ring-2 ring-primary border-primary" : ""
                    } ${draggedSectionId === section.id ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-center gap-1 pr-2">
                      {canReorder ? (
                        <div
                          className="pl-3 pr-1 py-4 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground"
                          title="Drag to reorder section"
                          aria-label={`Drag ${section.label} to reorder`}
                        >
                          <GripVertical className="h-4 w-4" />
                        </div>
                      ) : (
                        <div className="w-4 shrink-0" />
                      )}

                      <AccordionTrigger className="flex-1 py-4 px-2 text-sm font-semibold hover:no-underline">
                        <div className="flex flex-wrap items-center gap-2 text-left">
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-mono px-1.5 h-5"
                          >
                            {section.type}
                          </Badge>
                          <span>{section.label}</span>
                          {showToggle && !isEnabled && (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-muted-foreground h-5"
                            >
                              Hidden
                            </Badge>
                          )}
                        </div>
                      </AccordionTrigger>

                      {canReorder && reorderableIds.length > 1 && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={isFirstBody}
                            onClick={() => shiftBodySection(section.id, -1)}
                            aria-label={`Move ${section.label} up`}
                            title="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={isLastBody}
                            onClick={() => shiftBodySection(section.id, 1)}
                            aria-label={`Move ${section.label} down`}
                            title="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>

                    <AccordionContent className="px-4 sm:px-5 pt-0 pb-5 border-t bg-muted/5">
                      <div className="pt-4 space-y-4">
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => handleResetSection(section.id)}
                          >
                            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                            Reset section to default
                          </Button>
                        </div>

                        {section.type === "announcement_bar" &&
                          isEnabled &&
                          !String(
                            sectionValues.text ?? sectionValues.title ?? ""
                          ).trim() && (
                            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                              Add announcement text to show the bar on your storefront.
                            </p>
                          )}

                        {section.type === "header" && (
                          <div className="space-y-1.5 rounded-lg border bg-background p-3">
                            <Label className="text-sm font-medium">
                              Header &amp; Footer Logo
                            </Label>
                            <p className="text-[11px] text-muted-foreground">
                              Single source of truth synced with Store Branding.
                            </p>
                            <ImageUploadField
                              value={logoUrl}
                              onChange={handleLogoChange}
                              uploadEndpoint={uploadEndpoint}
                              fieldKey="logo"
                              sectionId="header"
                              label="Header Logo"
                              preset="logo"
                              compact={true}
                            />
                          </div>
                        )}

                        <SectionFieldGroup
                          section={section}
                          values={sectionValues}
                          categories={categories}
                          products={products}
                          uploadEndpoint={uploadEndpoint}
                          onChange={(key, val) =>
                            updateSectionField(section.id, key, val)
                          }
                        />
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          </div>

          {!embedded && (
            <>
              <Separator />

              {/* Live Draft Preview */}
              <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Eye className="h-4 w-4 text-primary" />
                      Live Draft Preview
                    </CardTitle>
                    <CardDescription>
                      Reflects unsaved token, section, image, and order changes before saving
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1 rounded-md border p-1 self-start sm:self-auto">
                    <Button
                      type="button"
                      variant={previewMode === "desktop" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setPreviewMode("desktop")}
                      className="h-7 px-2.5 text-xs"
                    >
                      <Monitor className="mr-1.5 h-3.5 w-3.5" />
                      Desktop
                    </Button>
                    <Button
                      type="button"
                      variant={previewMode === "mobile" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setPreviewMode("mobile")}
                      className="h-7 px-2.5 text-xs"
                    >
                      <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                      Phone
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex justify-center bg-muted/30 p-3 sm:p-4 rounded-b-lg">
                  <iframe
                    title="Theme draft preview"
                    src={previewUrl}
                    data-testid="theme-preview-iframe"
                    className={`border rounded-md bg-white transition-all duration-200 ${
                      previewMode === "mobile"
                        ? "w-full max-w-[390px] h-[720px]"
                        : "w-full h-[720px]"
                    }`}
                  />
                </CardContent>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
