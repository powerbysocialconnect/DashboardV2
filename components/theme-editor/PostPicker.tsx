"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, FileText, GripVertical, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LATEST_POSTS_MAX } from "@/lib/blog/latestPosts";
import { useSmoothReorder } from "./useSmoothReorder";

export type PickerPost = { id: string; title: string; coverUrl: string; publishedAt: string; category: string };

function dateText(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function Thumb({ post }: { post: PickerPost | undefined }) {
  if (post?.coverUrl) {
    // Owner photos come from any host, so a plain <img> is used.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={post.coverUrl} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded object-cover bg-muted" />;
  }
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
      <FileText className="h-4 w-4" aria-hidden="true" />
    </div>
  );
}

/**
 * "Choose posts" for the Latest posts section. The owner adds published posts and drags them into
 * the order they want, the same smooth drag as the Menus page. Drafts are never offered.
 */
export function PostPicker({
  storeId,
  selectedIds,
  onChange,
}: {
  storeId?: string;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const [posts, setPosts] = useState<PickerPost[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  // One request for the published posts, plus any chosen ones that are older than the newest 100.
  const idsKey = selectedIds.join(",");
  useEffect(() => {
    if (!storeId) return;
    const controller = new AbortController();
    const qs = new URLSearchParams({ ids: idsKey.split(",").slice(0, 12).join(",") });
    fetch(`/api/dashboard/stores/${storeId}/blog/published?${qs}`, { signal: controller.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { posts?: PickerPost[] }) => {
        setPosts(Array.isArray(d.posts) ? d.posts : []);
        setFailed(false);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setFailed(true);
      });
    return () => controller.abort();
    // Reload only when the set of chosen ids changes, not on a reorder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, [...selectedIds].sort().join(",")]);

  const byId = useMemo(() => new Map((posts ?? []).map((p) => [p.id, p])), [posts]);
  const { dragIndex, startDrag } = useSmoothReorder("latest-posts-chosen", (from, to) => {
    const next = [...selectedIds];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  });

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= selectedIds.length) return;
    const next = [...selectedIds];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  const available = useMemo(() => {
    const chosen = new Set(selectedIds);
    const q = query.trim().toLowerCase();
    return (posts ?? []).filter((p) => !chosen.has(p.id)).filter((p) => !q || p.title.toLowerCase().includes(q));
  }, [posts, selectedIds, query]);

  if (failed) {
    return <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">Your posts could not be loaded. Refresh the page and try again.</p>;
  }
  if (posts !== null && posts.length === 0) {
    return (
      <div className="space-y-2 rounded-lg border border-dashed p-4 text-center">
        <p className="text-xs text-muted-foreground">You have no published posts yet.</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/blog" target="_blank" rel="noopener">
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Write a post
          </Link>
        </Button>
      </div>
    );
  }

  const full = selectedIds.length >= LATEST_POSTS_MAX;
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">
          Shown in this order ({selectedIds.length} of {LATEST_POSTS_MAX} chosen)
        </p>
        {selectedIds.length === 0 ? (
          <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
            No posts chosen yet, so your newest posts show. Search below and press Add.
          </p>
        ) : (
          <ul className="space-y-1">
            {selectedIds.map((id, i) => {
              const post = byId.get(id);
              const name = post?.title ?? (posts === null ? "Loading post…" : "Post not available");
              return (
                <li
                  key={id}
                  data-drag-group="latest-posts-chosen"
                  className={`flex items-center gap-1.5 rounded-md border bg-background p-1.5 ${dragIndex === i ? "shadow-lg" : ""}`}
                >
                  <button
                    type="button"
                    onPointerDown={startDrag(i)}
                    aria-label={`Drag ${name} to reorder`}
                    className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
                  >
                    <GripVertical className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <Thumb post={post} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{name}</p>
                    {post && <p className="text-[11px] text-muted-foreground">{dateText(post.publishedAt)}</p>}
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-9" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${name} up`}>
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-9" disabled={i === selectedIds.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${name} down`}>
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-9" onClick={() => onChange(selectedIds.filter((x) => x !== id))} aria-label={`Remove ${name}`}>
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-3 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your posts" aria-label="Search your posts" className="pl-8" />
        </div>
        {posts === null ? (
          <p className="px-1 py-2 text-xs text-muted-foreground">Loading your posts…</p>
        ) : available.length === 0 ? (
          <p className="px-1 py-2 text-xs text-muted-foreground">{query.trim() ? "No posts match your search." : "All your published posts are already chosen."}</p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
            {available.slice(0, 50).map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-muted/50">
                <Thumb post={p} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs">{p.title}</p>
                  <p className="text-[11px] text-muted-foreground">{dateText(p.publishedAt)}</p>
                </div>
                <Button type="button" variant="outline" size="sm" className="h-9 px-2.5 text-xs" disabled={full} onClick={() => onChange([...selectedIds, p.id])} aria-label={`Add ${p.title}`}>
                  <Plus className="mr-1 h-3 w-3" aria-hidden="true" />
                  Add
                </Button>
              </li>
            ))}
          </ul>
        )}
        {full && <p className="text-[11px] text-amber-700 dark:text-amber-400">You can show up to {LATEST_POSTS_MAX} posts. Remove one to add another.</p>}
      </div>
    </div>
  );
}
