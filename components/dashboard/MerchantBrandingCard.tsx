"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  Check,
  Image as ImageIcon,
  Loader2,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import type { ThemeBrandingSpec, ThemeFieldDefinition } from "@/lib/themes/types";
import type { MerchantEditableSection } from "@/lib/themes/merchantBrandingSchema";
import {
  SOCIAL_LABELS,
  SOCIAL_PLATFORMS,
  type SocialPlatform,
} from "@/lib/social/links";

const SOCIAL_PLACEHOLDERS: Record<SocialPlatform, string> = {
  instagram: "@yourbrand or https://instagram.com/yourbrand",
  tiktok: "@yourbrand or https://tiktok.com/@yourbrand",
  x: "@yourbrand or https://x.com/yourbrand",
  facebook: "yourbrand or https://facebook.com/yourbrand",
  youtube: "@yourbrand or https://youtube.com/@yourbrand",
};

const EMPTY_SOCIAL_LINKS: Record<SocialPlatform, string> = {
  instagram: "",
  tiktok: "",
  x: "",
  facebook: "",
  youtube: "",
};

interface BrandingState {
  themeCode: string;
  brandingSpec: ThemeBrandingSpec | null;
  logoUrl: string;
  hasHero: boolean;
  hasFooter: boolean;
  editableSections: MerchantEditableSection[];
  sections: Record<string, Record<string, unknown>>;
  colors: {
    background: string;
    surface: string;
    text: string;
    accent: string;
    accentText: string;
  };
  socialLinks: Record<SocialPlatform, string>;
  pages: Array<{ title: string; slug: string }>;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hex1: string, hex2: string): number | null {
  const a = hexToRgb(hex1);
  const b = hexToRgb(hex2);
  if (!a || !b) return null;
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

async function downscaleImageToWebP(file: File, maxWidth: number): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const base = file.name.replace(/\.[^.]+$/, "");
          resolve(new File([blob], `${base}.webp`, { type: "image/webp" }));
        },
        "image/webp",
        0.88
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function assetFieldForSection(sectionId: string, fieldKey: string): string {
  if (sectionId === "hero" && (fieldKey === "desktopImage" || fieldKey === "backgroundImage" || fieldKey === "image")) {
    return "hero";
  }
  if (sectionId === "hero" && fieldKey === "mobileImage") {
    return "hero_mobile";
  }
  return `section__${sectionId}__${fieldKey}`;
}

export function MerchantBrandingCard({
  storeId,
  storeName,
}: {
  storeId: string;
  storeName?: string;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [showSafeArea, setShowSafeArea] = useState(true);
  const [state, setState] = useState<BrandingState | null>(null);
  const [defaults, setDefaults] = useState<BrandingState["colors"] | null>(null);

  const loadBranding = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/branding`);
      if (!res.ok) throw new Error("Failed to load branding");
      const data = await res.json();
      const loaded: BrandingState = {
        themeCode: data.themeCode || "core",
        brandingSpec: data.brandingSpec || null,
        logoUrl: data.logoUrl || "",
        hasHero: Boolean(data.hasHero),
        hasFooter: data.hasFooter !== false,
        editableSections: Array.isArray(data.editableSections) ? data.editableSections : [],
        sections: data.sections && typeof data.sections === "object" ? data.sections : {},
        colors: data.colors,
        socialLinks: {
          ...EMPTY_SOCIAL_LINKS,
          ...(data.socialLinks && typeof data.socialLinks === "object" ? data.socialLinks : {}),
        },
        pages: Array.isArray(data.pages) ? data.pages : [],
      };
      setState(loaded);
      const firstPreset = loaded.brandingSpec?.colorPresets?.[0];
      setDefaults(
        firstPreset
          ? {
              background: firstPreset.background,
              surface: firstPreset.surface || firstPreset.background,
              text: firstPreset.text,
              accent: firstPreset.accent,
              accentText: firstPreset.accentText || "#FFFFFF",
            }
          : data.colors
      );
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    void loadBranding();
  }, [loadBranding]);

  const textContrast = useMemo(() => {
    if (!state) return null;
    return contrastRatio(state.colors.background, state.colors.text);
  }, [state]);

  async function uploadAsset(
    file: File,
    field: string,
    uploadKey: string,
    onUrl: (url: string) => void
  ) {
    setUploadingField(uploadKey);
    try {
      const maxWidth = field === "logo" ? 1000 : field === "hero_mobile" ? 1080 : 1920;
      const processed = await downscaleImageToWebP(file, maxWidth);
      const formData = new FormData();
      formData.append("file", processed);
      formData.append("field", field);

      const res = await fetch(`/api/dashboard/stores/${storeId}/assets`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Upload failed");
        return;
      }
      onUrl(data.url);
      toast.success("Image uploaded — click Save Branding to publish");
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploadingField(null);
    }
  }

  function updateSectionField(sectionId: string, key: string, value: unknown) {
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sections: {
          ...prev.sections,
          [sectionId]: {
            ...(prev.sections[sectionId] || {}),
            [key]: value,
          },
        },
      };
    });
  }

  async function handleSave() {
    if (!state) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/branding`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logoUrl: state.logoUrl,
          colors: state.colors,
          sections: state.sections,
          ...(state.hasFooter ? { socialLinks: state.socialLinks } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save branding");
        return;
      }
      toast.success("Branding saved and live on your storefront");
      await loadBranding();
    } catch {
      toast.error("Network error while saving branding");
    } finally {
      setSaving(false);
    }
  }

  function renderScalarField(opts: {
    sectionId: string;
    field: ThemeFieldDefinition;
    value: unknown;
    uploadKey: string;
    assetField: string;
    onChange: (next: unknown) => void;
  }) {
    const { field, value, uploadKey, assetField, onChange } = opts;

    if (field.type === "boolean") {
      const checked = Boolean(value);
      return (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{field.label}</span>
          <div className="inline-flex rounded-md border p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onChange(true)}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                checked ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              On
            </button>
            <button
              type="button"
              onClick={() => onChange(false)}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                !checked ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Off
            </button>
          </div>
        </div>
      );
    }

    if (field.type === "image") {
      const strVal = typeof value === "string" ? value : "";
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">{field.label}</span>
            <div className="flex items-center gap-2">
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const raw = e.target.files?.[0];
                    e.target.value = "";
                    if (!raw) return;
                    void uploadAsset(raw, assetField, uploadKey, (url) => onChange(url));
                  }}
                  disabled={uploadingField !== null}
                />
                <span className="inline-flex h-8 items-center rounded-md border px-2.5 text-xs font-medium hover:bg-muted">
                  {uploadingField === uploadKey ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {strVal ? "Replace" : "Upload"}
                </span>
              </label>
              {strVal && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  onClick={() => onChange("")}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>
          {strVal && (
            <img
              src={strVal}
              alt={field.label}
              className="h-20 w-full rounded-md border object-cover bg-muted/30"
            />
          )}
        </div>
      );
    }

    if (field.type === "url") {
      const strVal = typeof value === "string" ? value : "";
      return (
        <div className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">{field.label}</span>
          <div className="flex gap-1.5">
            {state && state.pages.length > 0 && (
              <select
                value={state.pages.some((p) => `/${p.slug}` === strVal) ? strVal : ""}
                onChange={(e) => {
                  if (e.target.value) onChange(e.target.value);
                }}
                aria-label={`${field.label} page`}
                className="w-28 shrink-0 rounded-md border bg-background px-2 py-1.5 text-xs"
              >
                <option value="">Page…</option>
                {state.pages.map((p) => (
                  <option key={p.slug} value={`/${p.slug}`}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              value={strVal}
              onChange={(e) => onChange(e.target.value)}
              placeholder={field.placeholder || "/collections/all or https://..."}
              className="min-w-0 flex-1 rounded-md border bg-background px-2.5 py-1.5 text-sm"
            />
          </div>
        </div>
      );
    }

    if (field.type === "textarea" || field.type === "richtext") {
      const strVal = typeof value === "string" ? value : "";
      return (
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {field.label}
            {field.maxLength ? ` (max ${field.maxLength})` : ""}
          </span>
          <textarea
            rows={2}
            value={strVal}
            maxLength={field.maxLength}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            className="w-full rounded-md border bg-background px-2.5 py-1.5 text-sm"
          />
        </label>
      );
    }

    const strVal = typeof value === "string" ? value : "";
    return (
      <label className="block space-y-1">
        <span className="text-xs font-medium text-muted-foreground">
          {field.label}
          {field.maxLength ? ` (max ${field.maxLength})` : ""}
        </span>
        <input
          type="text"
          value={strVal}
          maxLength={field.maxLength}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          className="w-full rounded-md border bg-background px-2.5 py-1.5 text-sm"
        />
      </label>
    );
  }

  if (loading || !state) {
    return (
      <Card>
        <CardContent className="py-10 flex items-center justify-center text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading branding settings…
        </CardContent>
      </Card>
    );
  }

  const logoSize = state.brandingSpec?.logo.recommendedSize || "500 × 200 px";
  const presets = state.brandingSpec?.colorPresets || [];
  const heroValues = state.hasHero ? state.sections.hero || {} : {};
  const heroDesktopImage =
    typeof heroValues.desktopImage === "string"
      ? heroValues.desktopImage
      : typeof heroValues.backgroundImage === "string"
      ? heroValues.backgroundImage
      : "";
  const heroFocalPoint =
    typeof heroValues.focalPoint === "string" ? heroValues.focalPoint : "50% 50%";
  const announcementValues = state.sections.announcement_bar || {};
  const announcementEnabled = announcementValues.enabled !== false;
  const announcementText =
    typeof announcementValues.text === "string" ? announcementValues.text.trim() : "";
  const announcementLinkLabel =
    typeof announcementValues.linkLabel === "string" ? announcementValues.linkLabel.trim() : "";

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5" />
            Store Branding
          </CardTitle>
          <CardDescription>
            Customise your logo, colours, editable theme sections, and social links. Layout and section order are managed by PixeoCommerce.
          </CardDescription>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              Save Branding
            </>
          )}
        </Button>
      </CardHeader>

      <CardContent className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        {/* Left: Controls */}
        <div className="space-y-8">
          {/* 1. Logo */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Logo</h3>
                <p className="text-xs text-muted-foreground">
                  Recommended {logoSize} · PNG or WebP · max {state.brandingSpec?.logo.maxBytesMb || 5} MB
                </p>
              </div>
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const raw = e.target.files?.[0];
                    e.target.value = "";
                    if (!raw) return;
                    void uploadAsset(raw, "logo", "logo", (url) =>
                      setState((prev) => (prev ? { ...prev, logoUrl: url } : prev))
                    );
                  }}
                  disabled={uploadingField !== null}
                />
                <span className="inline-flex h-9 items-center rounded-md border px-3 text-xs font-medium hover:bg-muted">
                  {uploadingField === "logo" ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Upload Logo
                </span>
              </label>
            </div>
            {state.logoUrl && (
              <div className="flex items-center gap-4 rounded-lg border bg-muted/30 p-3">
                <img
                  src={state.logoUrl}
                  alt="Store logo"
                  className="h-10 max-w-[160px] object-contain"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setState({ ...state, logoUrl: "" })}
                >
                  Remove
                </Button>
              </div>
            )}
          </div>

          {/* 2. Colours */}
          <div className="space-y-4 border-t pt-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Theme Colours</h3>
                <p className="text-xs text-muted-foreground">
                  Choose a preset or pick Background, Text, and Accent colours
                </p>
              </div>
              {defaults && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setState({ ...state, colors: defaults })}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Reset to default
                </Button>
              )}
            </div>

            {presets.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {presets.map((preset) => {
                  const active =
                    state.colors.background.toLowerCase() === preset.background.toLowerCase() &&
                    state.colors.accent.toLowerCase() === preset.accent.toLowerCase();
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        setState({
                          ...state,
                          colors: {
                            background: preset.background,
                            surface: preset.surface || preset.background,
                            text: preset.text,
                            accent: preset.accent,
                            accentText: preset.accentText || "#FFFFFF",
                          },
                        })
                      }
                      className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs font-medium transition-colors ${
                        active ? "border-primary bg-muted" : "hover:bg-muted/50"
                      }`}
                    >
                      <span className="flex -space-x-1">
                        <span
                          className="h-4 w-4 rounded-full border"
                          style={{ backgroundColor: preset.background }}
                        />
                        <span
                          className="h-4 w-4 rounded-full border"
                          style={{ backgroundColor: preset.accent }}
                        />
                      </span>
                      <span className="truncate">{preset.name}</span>
                      {active && <Check className="ml-auto h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ["background", "Background"],
                  ["text", "Text"],
                  ["accent", "Button / Accent"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="space-y-1.5 text-xs font-medium">
                  <span className="block text-muted-foreground">{label}</span>
                  <div className="flex items-center gap-2 rounded-md border px-2 py-1.5">
                    <input
                      type="color"
                      value={state.colors[key]}
                      onChange={(e) =>
                        setState({
                          ...state,
                          colors: {
                            ...state.colors,
                            [key]: e.target.value,
                            ...(key === "background" ? { surface: e.target.value } : {}),
                          },
                        })
                      }
                      className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-[11px] uppercase">{state.colors[key]}</span>
                  </div>
                </label>
              ))}
            </div>

            {textContrast !== null && textContrast < 4.5 && (
              <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Low contrast ({textContrast.toFixed(1)}:1) between Background and Text — aim for at least 4.5:1.
                </span>
              </div>
            )}
          </div>

          {/* 3. Schema-driven editable theme sections */}
          {state.editableSections.map((section) => {
            const sectionValues = state.sections[section.id] || {};
            const isEnabled = sectionValues.enabled !== false;
            const isHeroSection = section.id === "hero" || section.type === "hero";

            return (
              <div key={section.id} className="space-y-3 rounded-lg border p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold">{section.label}</h4>
                    {section.description && (
                      <p className="text-xs text-muted-foreground">{section.description}</p>
                    )}
                    {isHeroSection && state.brandingSpec?.hero && (
                      <p className="text-xs text-muted-foreground">
                        Desktop: {state.brandingSpec.hero.recommendedSize} ({state.brandingSpec.hero.aspectRatio})
                        {state.brandingSpec.hero.mobileRecommendedSize
                          ? ` · Mobile: ${state.brandingSpec.hero.mobileRecommendedSize} (${state.brandingSpec.hero.mobileAspectRatio})`
                          : ""}
                      </p>
                    )}
                  </div>
                  {section.supportsToggle && (
                    <div className="inline-flex rounded-md border p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => updateSectionField(section.id, "enabled", true)}
                        className={`rounded px-2.5 py-1 font-medium transition-colors ${
                          isEnabled
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        On
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSectionField(section.id, "enabled", false)}
                        className={`rounded px-2.5 py-1 font-medium transition-colors ${
                          !isEnabled
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Off
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {section.fields.map((field) => {
                    if (field.type === "repeater") {
                      const items = Array.isArray(sectionValues[field.key])
                        ? (sectionValues[field.key] as Record<string, unknown>[])
                        : [];
                      const maxItems = field.maxItems ?? 12;
                      return (
                        <div key={field.key} className="space-y-2 border-t pt-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted-foreground">
                              {field.label} ({items.length}/{maxItems})
                            </span>
                            {items.length < maxItems && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                onClick={() => {
                                  const blank: Record<string, unknown> = {};
                                  for (const itemF of field.itemFields || []) {
                                    blank[itemF.key] = itemF.type === "boolean" ? false : "";
                                  }
                                  updateSectionField(section.id, field.key, [...items, blank]);
                                }}
                              >
                                <Plus className="mr-1 h-3 w-3" />
                                Add
                              </Button>
                            )}
                          </div>
                          <div className="space-y-3">
                            {items.map((item, idx) => (
                              <div key={idx} className="space-y-2 rounded-md border bg-muted/20 p-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    Item {idx + 1}
                                  </span>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 px-1.5 text-xs text-muted-foreground hover:text-destructive"
                                    onClick={() =>
                                      updateSectionField(
                                        section.id,
                                        field.key,
                                        items.filter((_, i) => i !== idx)
                                      )
                                    }
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                                {(field.itemFields || []).map((itemField) => (
                                  <div key={itemField.key}>
                                    {renderScalarField({
                                      sectionId: section.id,
                                      field: itemField,
                                      value: item[itemField.key],
                                      uploadKey: `${section.id}-${field.key}-${idx}-${itemField.key}`,
                                      assetField: `section__${section.id}__${field.key}__${itemField.key}`,
                                      onChange: (nextVal) => {
                                        const nextItems = items.map((row, i) =>
                                          i === idx ? { ...row, [itemField.key]: nextVal } : row
                                        );
                                        updateSectionField(section.id, field.key, nextItems);
                                      },
                                    })}
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={field.key}>
                        {renderScalarField({
                          sectionId: section.id,
                          field,
                          value: sectionValues[field.key],
                          uploadKey: `${section.id}-${field.key}`,
                          assetField: assetFieldForSection(section.id, field.key),
                          onChange: (nextVal) => updateSectionField(section.id, field.key, nextVal),
                        })}
                      </div>
                    );
                  })}

                  {isHeroSection && heroDesktopImage && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Tap image to set focal point ({heroFocalPoint})</span>
                        <button
                          type="button"
                          onClick={() => setShowSafeArea((v) => !v)}
                          className="underline hover:text-foreground"
                        >
                          {showSafeArea ? "Hide 60% safe area" : "Show 60% safe area"}
                        </button>
                      </div>
                      <div
                        className="relative aspect-[12/5] w-full cursor-crosshair overflow-hidden rounded-lg border bg-muted"
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
                          const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
                          updateSectionField(section.id, "focalPoint", `${x}% ${y}%`);
                        }}
                      >
                        <img
                          src={heroDesktopImage}
                          alt="Desktop hero"
                          className="h-full w-full object-cover"
                          style={{ objectPosition: heroFocalPoint }}
                        />
                        {showSafeArea && (
                          <div className="pointer-events-none absolute inset-[20%] border-2 border-dashed border-white/80 bg-black/10 flex items-center justify-center">
                            <span className="rounded bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                              60% Safe Area
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* 4. Social media (only when theme has a footer) */}
          {state.hasFooter && (
            <div className="space-y-3 border-t pt-6">
              <div>
                <h3 className="text-sm font-semibold">Social media</h3>
                <p className="text-xs text-muted-foreground">
                  Paste a full URL, domain, or @handle to show icons in your storefront footer. Leave blank to remove.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {SOCIAL_PLATFORMS.map((platform) => (
                  <div key={platform} className="space-y-1">
                    <label
                      htmlFor={`social-${platform}`}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {SOCIAL_LABELS[platform]}
                    </label>
                    <input
                      id={`social-${platform}`}
                      type="text"
                      value={state.socialLinks[platform] || ""}
                      onChange={(e) =>
                        setState({
                          ...state,
                          socialLinks: {
                            ...state.socialLinks,
                            [platform]: e.target.value,
                          },
                        })
                      }
                      placeholder={SOCIAL_PLACEHOLDERS[platform]}
                      className="w-full rounded-md border bg-background px-2.5 py-1.5 text-sm"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Live Mini Storefront Preview */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Live Preview
            </span>
            <Badge variant="outline" className="text-[10px]">
              {state.themeCode}
            </Badge>
          </div>
          <div
            className="overflow-hidden rounded-xl border shadow-sm"
            style={{
              backgroundColor: state.colors.background,
              color: state.colors.text,
            }}
          >
            {announcementEnabled && announcementText && (
              <div
                className="truncate px-3 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.18em]"
                style={{
                  backgroundColor: state.colors.accent,
                  color: state.colors.accentText,
                }}
              >
                {announcementText}
                {announcementLinkLabel ? ` · ${announcementLinkLabel}` : ""}
              </div>
            )}
            <div
              className="flex h-12 items-center justify-center border-b px-4"
              style={{ borderColor: "rgba(128,128,128,0.15)" }}
            >
              {state.logoUrl ? (
                <img src={state.logoUrl} alt="Preview logo" className="h-7 object-contain" />
              ) : (
                <span className="text-xs font-bold uppercase tracking-[0.2em]">
                  {storeName || "YOUR STORE"}
                </span>
              )}
            </div>
            {state.hasHero && (
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-black/5">
                {heroDesktopImage ? (
                  <img
                    src={heroDesktopImage}
                    alt="Hero preview"
                    className="h-full w-full object-cover"
                    style={{ objectPosition: heroFocalPoint }}
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs opacity-50">
                    Hero banner preview
                  </div>
                )}
              </div>
            )}
            <div className="p-5 text-center space-y-3">
              <p className="text-sm font-bold uppercase tracking-wide">Featured Collection</p>
              <span
                className="inline-block px-5 py-2 text-[11px] font-bold uppercase tracking-widest rounded"
                style={{
                  backgroundColor: state.colors.accent,
                  color: state.colors.accentText,
                }}
              >
                Shop Now
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
