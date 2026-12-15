"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Image as ImageIcon,
  Loader2,
  Palette,
  Save,
  Store,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import { useUnsavedChangesWarning } from "@/lib/dashboard/useUnsavedChangesWarning";
import { downscaleImageToWebP, makeBrowserIconPng } from "@/components/theme-editor/imageResize";
import {
  SOCIAL_LABELS,
  SOCIAL_PLATFORMS,
  type SocialPlatform,
} from "@/lib/social/links";
import { STORE_NAME_MAX, STORE_NAME_MIN } from "@/lib/stores/brandSettings";

const SOCIAL_PLACEHOLDERS: Record<SocialPlatform, string> = {
  instagram: "@yourbrand or https://instagram.com/yourbrand",
  tiktok: "@yourbrand or https://tiktok.com/@yourbrand",
  x: "@yourbrand or https://x.com/yourbrand",
  facebook: "yourbrand or https://facebook.com/yourbrand",
  youtube: "@yourbrand or https://youtube.com/@yourbrand",
};

type BrandValues = {
  name: string;
  logoUrl: string;
  faviconUrl: string;
  socialLinks: Record<SocialPlatform, string>;
};

type Loaded = BrandValues & { hasFooter: boolean };

function sameValues(a: BrandValues, b: BrandValues): boolean {
  if (a.name !== b.name || a.logoUrl !== b.logoUrl || a.faviconUrl !== b.faviconUrl) return false;
  return SOCIAL_PLATFORMS.every((p) => (a.socialLinks[p] || "") === (b.socialLinks[p] || ""));
}

function SectionHeading({
  id,
  icon,
  title,
  hint,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  hint: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5F3F1] text-[#141312]">
        {icon}
      </span>
      <div className="min-w-0">
        <h2 id={id} className="text-lg font-semibold leading-snug">{title}</h2>
        <p className={`mt-0.5 text-sm ${ui.muted}`}>{hint}</p>
      </div>
    </div>
  );
}

export function BrandSettingsCard({ storeId }: { storeId: string }) {
  const w = useSiteWords();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Loaded | null>(null);
  const [values, setValues] = useState<BrandValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"logo" | "favicon" | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/brand`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load your brand settings.");
      const next: Loaded = {
        name: data.name || "",
        logoUrl: data.logoUrl || "",
        faviconUrl: data.faviconUrl || "",
        socialLinks: data.socialLinks,
        hasFooter: data.hasFooter !== false,
      };
      setSaved(next);
      setValues({
        name: next.name,
        logoUrl: next.logoUrl,
        faviconUrl: next.faviconUrl,
        socialLinks: { ...next.socialLinks },
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load your brand settings.");
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => (saved && values ? !sameValues(saved, values) : false), [saved, values]);
  useUnsavedChangesWarning(dirty);
  const floatSaveBar = dirty || saving || message?.type === "error";

  const nameTrimmed = values?.name.trim() ?? "";
  const nameValid = nameTrimmed.length >= STORE_NAME_MIN && nameTrimmed.length <= STORE_NAME_MAX;

  // Pictures whose address would not load: show the neutral placeholder, never a broken image.
  const [broken, setBroken] = useState<Set<string>>(() => new Set());
  const markBroken = useCallback((src: string) => {
    setBroken((prev) => (prev.has(src) ? prev : new Set(prev).add(src)));
  }, []);

  function patch(next: Partial<BrandValues>) {
    setValues((prev) => (prev ? { ...prev, ...next } : prev));
    setMessage(null);
  }

  async function upload(file: File, kind: "logo" | "favicon") {
    setUploading(kind);
    setMessage(null);
    try {
      const processed =
        kind === "favicon" ? await makeBrowserIconPng(file) : await downscaleImageToWebP(file, 1000);
      const form = new FormData();
      form.append("file", processed);
      form.append("field", kind);
      const res = await fetch(`/api/dashboard/stores/${storeId}/assets`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed. Please try again.");
      patch(kind === "logo" ? { logoUrl: data.url } : { faviconUrl: data.url });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Upload failed. Please try again.",
      });
    } finally {
      setUploading(null);
    }
  }

  async function handleSave() {
    if (!values || !saved || !nameValid) return;
    setSaving(true);
    setMessage(null);
    try {
      // Send only what changed here. Nothing about theme colours, fonts or sections.
      const body: Record<string, unknown> = {};
      if (values.name.trim() !== saved.name) body.name = values.name;
      if (values.logoUrl !== saved.logoUrl) body.logoUrl = values.logoUrl;
      if (values.faviconUrl !== saved.faviconUrl) body.faviconUrl = values.faviconUrl;
      if (saved.hasFooter && SOCIAL_PLATFORMS.some((p) => (values.socialLinks[p] || "") !== (saved.socialLinks[p] || ""))) {
        body.socialLinks = values.socialLinks;
      }
      if (Object.keys(body).length === 0) {
        setSaving(false);
        return;
      }
      const res = await fetch(`/api/dashboard/stores/${storeId}/brand`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save. Please try again.");
      await load();
      setMessage({ type: "success", text: `Saved. Your ${w.site} now shows these changes.` });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Could not save. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading && !values) {
    return (
      <div className={`${ui.panel} flex items-center justify-center gap-2 p-10 text-sm ${ui.muted}`}>
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Loading your brand settings…
      </div>
    );
  }

  if (loadError || !values || !saved) {
    return (
      <div className={`${ui.panel} p-6`} role="alert">
        <p className="flex items-center gap-2 font-medium text-[#A32929]">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          {loadError || "Could not load your brand settings."}
        </p>
        <button type="button" className={`${ui.button} mt-4`} onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  }

  const iconPreview = values.faviconUrl || values.logoUrl;
  const iconIsFallback = !values.faviconUrl && Boolean(values.logoUrl);
  const shownName = nameTrimmed || `Your ${w.site}`;

  return (
    <div className="space-y-6 pb-28">
      <div className="grid gap-6 lg:grid-cols-2">
      {/* Store name */}
      <section className={`${ui.panel} space-y-4 p-5 sm:p-6`} aria-labelledby="brand-name-heading">
        <SectionHeading
          id="brand-name-heading"
          icon={<Store className="h-5 w-5" aria-hidden="true" />}
          title={`${w.Site} name`}
          hint={`Shown in your ${w.site} header when there is no logo, in emails and in browser tabs.`}
        />
        <div>
          <label htmlFor="brand-store-name" className={ui.label}>
            {w.Site} name
          </label>
          <input
            id="brand-store-name"
            className={ui.input}
            value={values.name}
            maxLength={STORE_NAME_MAX + 20}
            onChange={(e) => patch({ name: e.target.value })}
            aria-invalid={!nameValid}
            aria-describedby={!nameValid ? "brand-name-error" : undefined}
            placeholder={`My ${w.site}`}
          />
          {!nameValid && (
            <p id="brand-name-error" className={ui.error}>
              Use {STORE_NAME_MIN} to {STORE_NAME_MAX} characters.
            </p>
          )}
        </div>
      </section>

      {/* Browser icon */}
      <section className={`${ui.panel} space-y-4 p-5 sm:p-6`} aria-labelledby="brand-icon-heading">
        <SectionHeading
          id="brand-icon-heading"
          icon={<Globe className="h-5 w-5" aria-hidden="true" />}
          title="Browser icon"
          hint="The small square picture in the browser tab. Use a simple square image, at least 64 × 64 px. We resize it for you. If you leave it empty, we use your logo."
        />
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#B8AEA7] bg-[#FAFAFA]">
              {iconPreview && !broken.has(iconPreview) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={iconPreview}
                  alt="Browser icon preview"
                  className="h-full w-full object-contain p-1"
                  onError={() => markBroken(iconPreview)}
                />
              ) : (
                <Globe className="h-6 w-6 text-[#756D67]" aria-hidden="true" />
              )}
            </div>
            <div
              className="flex h-10 min-w-0 max-w-[15rem] items-center gap-2 rounded-t-lg border border-b-0 border-[#E5E0DA] bg-white px-3 shadow-sm"
              aria-label="How the tab looks"
            >
              {iconPreview && !broken.has(iconPreview) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={iconPreview}
                  alt=""
                  className="h-4 w-4 shrink-0 object-contain"
                  onError={() => markBroken(iconPreview)}
                />
              ) : (
                <Globe className="h-4 w-4 shrink-0 text-[#756D67]" aria-hidden="true" />
              )}
              <span className="truncate text-sm">{shownName}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${ui.button} cursor-pointer whitespace-nowrap`}>
              {uploading === "favicon" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-4 w-4" aria-hidden="true" />
              )}
              {values.faviconUrl ? "Replace icon" : "Upload icon"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={uploading !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void upload(file, "favicon");
                }}
              />
            </label>
            {values.faviconUrl && (
              <button type="button" className={`${ui.button} whitespace-nowrap`} onClick={() => patch({ faviconUrl: "" })}>
                <X className="h-4 w-4" aria-hidden="true" />
                Remove
              </button>
            )}
          </div>
        </div>
        {iconPreview && broken.has(iconPreview) && (
          <p role="alert" className="flex items-center gap-2 text-sm text-[#A32929]" data-testid="icon-broken">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            We could not load this picture. Upload it again, or remove it to use your logo.
          </p>
        )}
        {iconIsFallback && (
          <p className={`text-sm ${ui.muted}`}>No icon yet, so browser tabs will show your logo.</p>
        )}
        {!iconPreview && (
          <p className={`text-sm ${ui.muted}`}>No icon or logo yet, so browser tabs will show the default icon.</p>
        )}
      </section>

      {/* Logo */}
      <section className={`${ui.panel} space-y-4 p-5 sm:p-6 lg:col-span-2`} aria-labelledby="brand-logo-heading">
        <SectionHeading
          id="brand-logo-heading"
          icon={<ImageIcon className="h-5 w-5" aria-hidden="true" />}
          title="Logo"
          hint={`Shown in your ${w.site} header and footer. PNG, JPEG or WebP, up to 5 MB. A wide picture around 500 × 200 px works best.`}
        />
        <div className="grid gap-4 lg:grid-cols-2 lg:items-center">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-24 w-full items-center justify-center rounded-xl border border-dashed border-[#B8AEA7] bg-[#FAFAFA] p-3 sm:w-64 lg:w-44">
            {values.logoUrl && !broken.has(values.logoUrl) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={values.logoUrl}
                alt="Your logo"
                className="max-h-full max-w-full object-contain"
                onError={() => markBroken(values.logoUrl)}
              />
            ) : (
              <span className={`flex items-center gap-2 text-sm ${ui.muted}`}>
                <ImageIcon className="h-5 w-5" aria-hidden="true" />
                {values.logoUrl ? "Picture not available" : "No logo yet"}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${ui.button} cursor-pointer`}>
              {uploading === "logo" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-4 w-4" aria-hidden="true" />
              )}
              {values.logoUrl ? "Replace logo" : "Upload logo"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={uploading !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void upload(file, "logo");
                }}
              />
            </label>
            {values.logoUrl && (
              <button type="button" className={ui.button} onClick={() => patch({ logoUrl: "" })}>
                <X className="h-4 w-4" aria-hidden="true" />
                Remove
              </button>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="brand-logo-url" className={ui.label}>
            Or paste an image address
          </label>
          <input
            id="brand-logo-url"
            className={ui.input}
            value={values.logoUrl}
            onChange={(e) => patch({ logoUrl: e.target.value })}
            placeholder="https://example.com/logo.png"
            inputMode="url"
          />
        </div>
        </div>
        {values.logoUrl && broken.has(values.logoUrl) && (
          <p role="alert" className="flex items-center gap-2 text-sm text-[#A32929]" data-testid="logo-broken">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            We could not load this logo. Check the address, or upload the picture again.
          </p>
        )}
      </section>

      {/* Social links */}
      {saved.hasFooter && (
        <section className={`${ui.panel} space-y-4 p-5 sm:p-6 lg:col-span-2`} aria-labelledby="brand-social-heading">
          <SectionHeading
          id="brand-social-heading"
            icon={<Globe className="h-5 w-5" aria-hidden="true" />}
            title="Social links"
            hint={`Paste a full link or an @username. The icons show in your ${w.site} footer. Leave a box empty to remove it.`}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SOCIAL_PLATFORMS.map((platform) => (
              <div key={platform}>
                <label htmlFor={`brand-social-${platform}`} className={ui.label}>
                  {SOCIAL_LABELS[platform]}
                </label>
                <input
                  id={`brand-social-${platform}`}
                  className={ui.input}
                  value={values.socialLinks[platform] || ""}
                  onChange={(e) =>
                    patch({ socialLinks: { ...values.socialLinks, [platform]: e.target.value } })
                  }
                  placeholder={SOCIAL_PLACEHOLDERS[platform]}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      </div>

      {/* Where the rest lives */}
      <p className={`flex items-start gap-2 text-sm ${ui.muted}`}>
        <Palette className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Looking for colours and fonts? They are in the{" "}
          <Link href="/dashboard/theme/editor" className="font-medium text-[#141312] underline underline-offset-4">
            theme editor
          </Link>
          .
        </span>
      </p>

      {/* Save bar: floats only while something needs attention (unsaved changes, saving, or a
          failed save); otherwise it sits in the page flow and never covers a field. */}
      <div
        data-testid="brand-save-bar"
        data-floating={floatSaveBar ? "true" : "false"}
        className={`-mx-1 rounded-xl border border-[#E5E0DA] bg-white/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/85 ${
          floatSaveBar ? "sticky bottom-20 z-30" : "relative"
        }`}
      >
        <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-h-6 text-sm" role={message?.type === "error" ? "alert" : "status"} aria-live="polite">
            {message ? (
              <span
                className={`flex items-center gap-2 font-medium ${
                  message.type === "error" ? "text-[#A32929]" : "text-[#1F6B3A]"
                }`}
              >
                {message.type === "error" ? (
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                {message.text}
              </span>
            ) : dirty ? (
              <span className="font-medium text-[#8A5A00]">You have changes that are not saved.</span>
            ) : (
              <span className={ui.muted}>All changes are saved.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={ui.button}
              disabled={!dirty || saving}
              onClick={() => {
                setValues({
                  name: saved.name,
                  logoUrl: saved.logoUrl,
                  faviconUrl: saved.faviconUrl,
                  socialLinks: { ...saved.socialLinks },
                });
                setMessage(null);
              }}
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              Discard
            </button>
            <button
              type="button"
              className={ui.primary}
              disabled={!dirty || saving || !nameValid || uploading !== null}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
