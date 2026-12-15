"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import { ui } from "@/components/dashboard/dashboard-shell";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { effectiveStatus, type CategoryRow, type PostRow, type PostStatus } from "@/lib/blog/model";
import PostEditor, { EMPTY_DRAFT, draftFromPost, payloadFromDraft, type PostDraft } from "@/components/dashboard/blog/PostEditor";
import CategoriesPanel from "@/components/dashboard/blog/CategoriesPanel";
import { jsonInit, message, request } from "@/components/dashboard/blog/api";

const STATUS_LABEL: Record<PostStatus, string> = { draft: "Draft", scheduled: "Scheduled", published: "Published" };
const STATUS_STYLE: Record<PostStatus, string> = {
  draft: "bg-[#F5F3F1] text-[#4A433F]",
  scheduled: "bg-[#FFF4DB] text-[#6B4A00]",
  published: "bg-[#E4F4E8] text-[#14532D]",
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default function DashboardBlogPage() {
  const [storeId, setStoreId] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** null = the list; "new" or a post id = the editor. */
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<PostDraft>(EMPTY_DRAFT);
  const [wasLive, setWasLive] = useState(false);
  const [deleting, setDeleting] = useState<PostRow | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | PostStatus>("all");

  const base = `/api/dashboard/stores/${storeId}/blog`;

  const load = useCallback(async (id: string) => {
    const json = await request<{ posts: PostRow[]; categories: CategoryRow[] }>(`/api/dashboard/stores/${id}/blog/posts`);
    setPosts(json.posts);
    setCategories(json.categories);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;
        const { data: store } = await supabase
          .from("stores")
          .select("id, subdomain")
          .eq(...(await activeStoreFilter(user.id)))
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!store?.id) return;
        setStoreId(store.id);
        try {
          setOrigin(await getPrimaryStoreOrigin(supabase, store));
        } catch {
          /* Preview is optional. */
        }
        await load(store.id);
      } catch (err) {
        setError(message(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [load]);

  async function change(work: () => Promise<unknown>): Promise<boolean> {
    if (!storeId || busy) return false;
    setBusy(true);
    setError(null);
    try {
      await work();
      await load(storeId);
      return true;
    } catch (err) {
      setError(message(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function open(post: PostRow | null) {
    setError(null);
    if (post) {
      const live = effectiveStatus(post);
      setDraft(draftFromPost(post, live));
      setWasLive(live === "published");
    } else {
      setDraft(EMPTY_DRAFT);
      setWasLive(false);
    }
    setEditing(post ? post.id : "new");
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const payload = payloadFromDraft(draft);
    const ok = await change(() =>
      editing === "new"
        ? request(`${base}/posts`, jsonInit("POST", payload))
        : request(`${base}/posts/${editing}`, jsonInit("PATCH", payload))
    );
    if (ok) setEditing(null);
  }

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return posts.filter((p) => {
      if (filter !== "all" && effectiveStatus(p) !== filter) return false;
      return !needle || p.title.toLowerCase().includes(needle);
    });
  }, [posts, query, filter]);

  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "Uncategorised";

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className={cn(ui.skeleton, "h-10 w-48")} />
        <div className={cn(ui.skeleton, "h-24 w-full")} />
        <div className={cn(ui.skeleton, "h-24 w-full")} />
      </div>
    );
  }

  if (!storeId) {
    return <p className={ui.muted}>We could not find your site. Please sign in again.</p>;
  }

  const errorBox = error && (
    <p role="alert" className={ui.error}>
      {error}
    </p>
  );

  if (editing) {
    const saved = editing !== "new" ? posts.find((p) => p.id === editing) : null;
    return (
      <PostEditor
        isNew={editing === "new"}
        storeId={storeId}
        draft={draft}
        setDraft={setDraft}
        categories={categories}
        busy={busy}
        errorBox={errorBox}
        wasLive={wasLive}
        previewUrl={saved && origin ? `${origin}/blog/${saved.slug}?preview=true` : null}
        onSubmit={save}
        onBack={() => {
          setEditing(null);
          setError(null);
        }}
      />
    );
  }

  const filters: { value: "all" | PostStatus; label: string }[] = [
    { value: "all", label: "All" },
    { value: "published", label: "Published" },
    { value: "scheduled", label: "Scheduled" },
    { value: "draft", label: "Drafts" },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className={ui.heading}>Blog</h1>
          <p className={ui.muted}>Write posts, keep drafts, and plan what goes live.</p>
        </div>
        <button type="button" className={ui.primary} onClick={() => open(null)}>
          <Plus aria-hidden="true" className="h-5 w-5" />
          New post
        </button>
      </div>

      {errorBox}

      {posts.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B625D]" />
            <input
              type="search"
              aria-label="Search posts"
              placeholder="Search posts"
              className={`${ui.input} pl-9`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
            {filters.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={cn(
                  `inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-medium ${ui.focus}`,
                  filter === f.value ? "border-[#141312] bg-[#141312] text-white" : "border-[#E5E0DA] bg-white hover:bg-[#F5F3F1]"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {posts.length === 0 ? (
        <div className={`${ui.panel} p-8 text-center`}>
          <h2 className={ui.subheading}>No posts yet</h2>
          <p className={`mx-auto mt-2 max-w-md ${ui.muted}`}>
            Share news, tips or stories with your visitors. Start with a draft. Nothing goes live until you publish it.
          </p>
          <button type="button" className={`${ui.primary} mt-5`} onClick={() => open(null)}>
            <Plus aria-hidden="true" className="h-5 w-5" />
            Write your first post
          </button>
        </div>
      ) : shown.length === 0 ? (
        <p className={ui.muted}>No posts match. Try another word or filter.</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((post) => {
            const status = effectiveStatus(post);
            return (
              <li key={post.id} className={`${ui.panel} flex flex-wrap items-center gap-3 p-3 sm:p-4`}>
                {post.cover_url ? (
                  <img src={post.cover_url} alt="" className="h-16 w-24 shrink-0 rounded-md object-cover" />
                ) : (
                  <div className="h-16 w-24 shrink-0 rounded-md bg-[#F5F3F1]" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate font-medium">{post.title}</p>
                  <p className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${ui.muted}`}>
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span>
                    {post.published_at && <span>{dateFormat.format(new Date(post.published_at))}</span>}
                    <span>{categoryName(post.category_id)}</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className={ui.button} onClick={() => open(post)} aria-label={`Edit ${post.title}`}>
                    <Pencil aria-hidden="true" className="h-4 w-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    className={ui.button}
                    onClick={() => setDeleting(post)}
                    aria-label={`Delete ${post.title}`}
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <CategoriesPanel
        categories={categories}
        busy={busy}
        onAdd={(name) => change(() => request(`${base}/categories`, jsonInit("POST", { name })))}
        onRename={(id, name) => change(() => request(`${base}/categories/${id}`, jsonInit("PATCH", { name })))}
        onDelete={(id) => change(() => request(`${base}/categories/${id}`, { method: "DELETE" }))}
      />

      {busy && (
        <p className={`flex items-center gap-2 ${ui.muted}`} role="status">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          Saving
        </p>
      )}

      <AlertDialog open={Boolean(deleting)} onOpenChange={(isOpen) => !isOpen && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.title} will be removed for good. To take it down for now, open it and choose Draft.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = deleting;
                if (target) void change(() => request(`${base}/posts/${target.id}`, { method: "DELETE" }));
              }}
            >
              Delete post
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
