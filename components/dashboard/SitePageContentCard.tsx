"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowDown, ArrowUp, FileText, Loader2, Plus, Save, Trash2 } from "lucide-react";
import {
  getDefaultSitePageContent,
  getSiteStarterLayout,
  type SitePageContent,
} from "@/lib/themes/siteStarterLayout";

const SITE_ADDABLE_SECTIONS = [
  { type: "hero", label: "Hero" },
  { type: "rich_text", label: "Rich text" },
  { type: "image_text", label: "Image + text" },
  { type: "service_features", label: "Service features" },
  { type: "testimonials", label: "Testimonials" },
  { type: "faq", label: "FAQ" },
  { type: "contact_form", label: "Contact form" },
  { type: "cta_banner", label: "CTA banner" },
] as const;

export function SitePageContentCard({
  storeId,
  storeName,
  initialContent,
  sectionEditing = false,
}: {
  storeId: string;
  storeName: string;
  initialContent?: SitePageContent | null;
  sectionEditing?: boolean;
}) {
  const [content, setContent] = useState<SitePageContent>(
    () => initialContent ?? getDefaultSitePageContent({ name: storeName })
  );
  const [customLayout, setCustomLayout] = useState<Array<Record<string, any>>>([]);
  const [newSectionType, setNewSectionType] = useState<string>("rich_text");
  const [loading, setLoading] = useState(!initialContent);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialContent) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/dashboard/stores/${storeId}/branding`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data.siteContent) {
          setContent(data.siteContent);
        }
        if (!cancelled && Array.isArray(data.customLayout)) {
          setCustomLayout(
            data.customLayout.length > 0
              ? data.customLayout
              : (getSiteStarterLayout({ name: storeName }) as Array<Record<string, any>>)
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [storeId, storeName, initialContent]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = { siteContent: content };
      if (sectionEditing) {
        payload.customLayout = customLayout;
      }
      const res = await fetch(`/api/dashboard/stores/${storeId}/branding`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not save page content");
      }
      toast.success("Page content saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save page content");
    } finally {
      setSaving(false);
    }
  }

  function updateFeature(index: 0 | 1 | 2, field: "title" | "subtitle", value: string) {
    setContent((prev) => {
      const nextFeatures = [...prev.features] as SitePageContent["features"];
      nextFeatures[index] = { ...nextFeatures[index], [field]: value };
      return { ...prev, features: nextFeatures };
    });
  }

  function addCustomSection() {
    const id = `sec-${Date.now()}`;
    const defaultsByType: Record<string, Record<string, any>> = {
      hero: { id, type: "hero", enabled: true, variant: "centered", heading: storeName, subheading: "Welcome", button_text: "Get in touch", button_url: "#contact" },
      rich_text: { id, type: "rich_text", enabled: true, heading: "New section", content: "Add your copy here." },
      image_text: { id, type: "image_text", enabled: true, heading: "Feature highlight", content: "Describe your service.", image_url: "" },
      service_features: { id, type: "service_features", enabled: true, items: [{ title: "Highlight 1", subtitle: "Detail" }] },
      testimonials: { id, type: "testimonials", enabled: true, heading: "Testimonials", items: [{ quote: "Great service!", author: "Client" }] },
      faq: { id, type: "faq", enabled: true, heading: "Frequently asked questions", items: [{ question: "How does it work?", answer: "Reach out anytime." }] },
      contact_form: { id: "contact", type: "contact_form", enabled: true, form_heading: "Get in touch", email: content.contactEmail || "" },
      cta_banner: { id, type: "cta_banner", enabled: true, cta_heading: "Ready to start?", cta_button_text: "Contact us", cta_button_url: "#contact" },
    };
    setCustomLayout((prev) => [...prev, defaultsByType[newSectionType] || defaultsByType.rich_text]);
  }

  function moveCustomSection(idx: number, dir: -1 | 1) {
    setCustomLayout((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }

  function removeCustomSection(idx: number) {
    setCustomLayout((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateCustomSectionField(idx: number, key: string, value: string) {
    setCustomLayout((prev) =>
      prev.map((sec, i) => (i === idx ? { ...sec, [key]: value } : sec))
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4" />
          Page content
        </CardTitle>
        <CardDescription>
          Edit the hero, about section, key highlights, and contact email shown on your site homepage.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading page content...
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="site-hero-heading">Hero heading</Label>
                <Input
                  id="site-hero-heading"
                  value={content.heroHeading}
                  onChange={(e) =>
                    setContent((prev) => ({ ...prev, heroHeading: e.target.value }))
                  }
                  maxLength={100}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="site-hero-cta">Hero button text</Label>
                <Input
                  id="site-hero-cta"
                  value={content.heroButtonText}
                  onChange={(e) =>
                    setContent((prev) => ({ ...prev, heroButtonText: e.target.value }))
                  }
                  maxLength={40}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="site-hero-subheading">Hero subheading</Label>
                <Input
                  id="site-hero-subheading"
                  value={content.heroSubheading}
                  onChange={(e) =>
                    setContent((prev) => ({ ...prev, heroSubheading: e.target.value }))
                  }
                  maxLength={240}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="site-about-text">About text</Label>
              <Textarea
                id="site-about-text"
                rows={4}
                value={content.aboutText}
                onChange={(e) =>
                  setContent((prev) => ({ ...prev, aboutText: e.target.value }))
                }
                maxLength={1200}
              />
            </div>

            <div className="space-y-3">
              <Label>3 feature highlights</Label>
              <div className="grid gap-3 md:grid-cols-3">
                {([0, 1, 2] as const).map((idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border p-3">
                    <Input
                      aria-label={`Feature ${idx + 1} title`}
                      placeholder={`Feature ${idx + 1} title`}
                      value={content.features[idx]?.title || ""}
                      onChange={(e) => updateFeature(idx, "title", e.target.value)}
                      maxLength={80}
                    />
                    <Textarea
                      aria-label={`Feature ${idx + 1} description`}
                      placeholder="Short description"
                      rows={2}
                      value={content.features[idx]?.subtitle || ""}
                      onChange={(e) => updateFeature(idx, "subtitle", e.target.value)}
                      maxLength={220}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="max-w-sm space-y-1.5">
              <Label htmlFor="site-contact-email">Contact email</Label>
              <Input
                id="site-contact-email"
                type="email"
                placeholder="hello@yourdomain.com"
                value={content.contactEmail}
                onChange={(e) =>
                  setContent((prev) => ({ ...prev, contactEmail: e.target.value }))
                }
                maxLength={160}
              />
            </div>

            {sectionEditing && (
              <div className="space-y-3 border-t pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Label>Homepage sections</Label>
                    <p className="text-xs text-muted-foreground">
                      Add, remove, reorder, and add images to sections on your homepage.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Add section type"
                      value={newSectionType}
                      onChange={(e) => setNewSectionType(e.target.value)}
                      className="h-9 rounded-md border bg-background px-2 text-xs"
                    >
                      {SITE_ADDABLE_SECTIONS.map((s) => (
                        <option key={s.type} value={s.type}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <Button type="button" size="sm" variant="outline" onClick={addCustomSection}>
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Add section
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  {customLayout.map((sec, idx) => (
                    <div key={`${sec.id || sec.type}-${idx}`} className="rounded-lg border p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {String(sec.type).replace(/_/g, " ")}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={idx === 0}
                            onClick={() => moveCustomSection(idx, -1)}
                            aria-label="Move section up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={idx === customLayout.length - 1}
                            onClick={() => moveCustomSection(idx, 1)}
                            aria-label="Move section down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => removeCustomSection(idx)}
                            aria-label="Remove section"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          placeholder="Heading"
                          value={String(sec.heading ?? sec.form_heading ?? sec.cta_heading ?? "")}
                          onChange={(e) =>
                            updateCustomSectionField(
                              idx,
                              sec.type === "contact_form"
                                ? "form_heading"
                                : sec.type === "cta_banner"
                                ? "cta_heading"
                                : "heading",
                              e.target.value
                            )
                          }
                        />
                        {(sec.type === "image_text" || sec.type === "hero") && (
                          <Input
                            placeholder="Image URL (https://...)"
                            value={String(sec.image_url ?? sec.background_image_url ?? "")}
                            onChange={(e) =>
                              updateCustomSectionField(
                                idx,
                                sec.type === "hero" ? "background_image_url" : "image_url",
                                e.target.value
                              )
                            }
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save page content
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
