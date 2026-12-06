"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Edit2,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";

interface OwnerPageRow {
  id: string;
  title: string;
  slug: string;
  content: string;
  is_published: boolean;
  show_in_header: boolean;
  show_in_footer: boolean;
  updated_at: string;
}

export default function OwnerPagesPage() {
  const supabase = createClient();
  const [storeId, setStoreId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pages, setPages] = useState<OwnerPageRow[]>([]);
  const [maxPages, setMaxPages] = useState<number | null>(1);
  const [currentTotal, setCurrentTotal] = useState(1);
  const [canCreate, setCanCreate] = useState(false);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [content, setContent] = useState("");
  const [showInHeader, setShowInHeader] = useState(true);
  const [showInFooter, setShowInFooter] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadPages = useCallback(async (id: string) => {
    const res = await fetch(`/api/dashboard/stores/${id}/pages`);
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to load pages");
      return;
    }
    setPages(data.pages || []);
    setMaxPages(data.maxPages ?? null);
    setCurrentTotal(data.currentTotal ?? 1);
    setCanCreate(Boolean(data.canCreate));
    setLimitMessage(data.limitMessage || null);
  }, []);

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data: storeData } = await supabase
        .from("stores")
        .select("id")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (storeData?.id) {
        setStoreId(storeData.id);
        await loadPages(storeData.id);
      }
      setLoading(false);
    }
    init();
  }, [supabase, loadPages]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setSlug("");
    setContent("");
    setShowInHeader(true);
    setShowInFooter(false);
    setIsPublished(true);
  }

  function startEdit(p: OwnerPageRow) {
    setEditingId(p.id);
    setTitle(p.title);
    setSlug(p.slug);
    setContent(p.content);
    setShowInHeader(p.show_in_header);
    setShowInFooter(p.show_in_footer);
    setIsPublished(p.is_published);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!storeId) return;
    setSaving(true);
    try {
      const url = editingId
        ? `/api/dashboard/stores/${storeId}/pages/${editingId}`
        : `/api/dashboard/stores/${storeId}/pages`;
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          slug: slug || title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
          content,
          show_in_header: showInHeader,
          show_in_footer: showInFooter,
          is_published: isPublished,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save page");
      toast.success(editingId ? "Page updated" : "Page created");
      resetForm();
      await loadPages(storeId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save page");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(pageId: string) {
    if (!storeId) return;
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/pages/${pageId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Delete failed");
      }
      toast.success("Page deleted");
      if (editingId === pageId) resetForm();
      await loadPages(storeId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete page");
    }
  }

  async function handleTogglePublish(page: OwnerPageRow) {
    if (!storeId) return;
    const res = await fetch(`/api/dashboard/stores/${storeId}/pages/${page.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_published: !page.is_published }),
    });
    if (res.ok) {
      await loadPages(storeId);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading pages...
      </div>
    );
  }

  if (maxPages === 1) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Pages</h1>
          <p className="text-muted-foreground">
            Create extra pages like About, Services, or Contact for your website.
          </p>
        </div>

        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-amber-700" />
              Extra pages require Basic Site
            </CardTitle>
            <CardDescription>
              Starter Site includes 1 homepage. Upgrade to Basic Site for up to 3 pages (homepage + 2 custom pages), header navigation links, and more.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/dashboard/billing">
                <Sparkles className="mr-2 h-4 w-4" />
                Change plan
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Pages</h1>
          <p className="text-muted-foreground">
            Manage your site pages and header navigation ({currentTotal}
            {maxPages ? ` of ${maxPages}` : ""} pages used, including homepage).
          </p>
        </div>
        {!canCreate && limitMessage && (
          <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
            <span>{limitMessage}</span>
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/billing">Change plan</Link>
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4" />
              {editingId ? "Edit page" : "New page"}
            </CardTitle>
            <CardDescription>
              Published pages marked for the header appear in your site navigation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="page-title">Title</Label>
                <Input
                  id="page-title"
                  placeholder="About Us"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (!editingId && !slug) {
                      setSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-")
                          .replace(/^-|-$/g, "")
                      );
                    }
                  }}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="page-slug">URL slug</Label>
                <Input
                  id="page-slug"
                  placeholder="about"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="page-content">Page content</Label>
                <Textarea
                  id="page-content"
                  rows={5}
                  placeholder="Write your page content..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                />
              </div>
              <div className="space-y-2 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showInHeader}
                    onChange={(e) => setShowInHeader(e.target.checked)}
                  />
                  Show in header navigation
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showInFooter}
                    onChange={(e) => setShowInFooter(e.target.checked)}
                  />
                  Show in footer links
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                  />
                  Published
                </label>
              </div>
              <div className="flex gap-2">
                <Button
                  type="submit"
                  className="flex-1"
                  disabled={saving || (!editingId && !canCreate)}
                >
                  {saving ? "Saving..." : editingId ? "Save changes" : "Create page"}
                </Button>
                {editingId && (
                  <Button type="button" variant="outline" onClick={resetForm}>
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4" />
              Your pages
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-4 py-3">
              <div>
                <p className="text-sm font-medium">Homepage</p>
                <p className="text-xs text-muted-foreground">/</p>
              </div>
              <Badge variant="secondary">Always included</Badge>
            </div>

            {pages.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No extra pages created yet.
              </p>
            ) : (
              pages.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium">{p.title}</p>
                      <Badge variant={p.is_published ? "default" : "outline"}>
                        {p.is_published ? "Published" : "Draft"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">/{p.slug}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleTogglePublish(p)}
                      title={p.is_published ? "Unpublish" : "Publish"}
                    >
                      {p.is_published ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => startEdit(p)}
                      title="Edit"
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(p.id)}
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
