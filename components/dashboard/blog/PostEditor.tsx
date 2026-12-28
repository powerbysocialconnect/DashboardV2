"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ExternalLink, ImagePlus, Loader2, X } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import RichTextField from "@/components/dashboard/RichTextField";
import { BLOG_LIMITS, slugify, type CategoryRow, type PostRow, type PostStatus } from "@/lib/blog/model";
import { fromLocalInput, message, request, toLocalInput } from "./api";

export interface PostDraft {
  title: string;
  slug: string;
  summary: string;
  body_html: string;
  cover_url: string;
  cover_alt: string;
  category_id: string;
  tags: string;
  author_name: string;
  seo_title: string;
  seo_description: string;
  share_image_url: string;
  status: PostStatus;
  scheduled_at: string;
}

export const EMPTY_DRAFT: PostDraft = {
  title: "",
  slug: "",
  summary: "",
  body_html: "",
  cover_url: "",
  cover_alt: "",
  category_id: "",
  tags: "",
  author_name: "",
  seo_title: "",
  seo_description: "",
  share_image_url: "",
  status: "draft",
  scheduled_at: "",
};

export function draftFromPost(post: PostRow, live: PostStatus): PostDraft {
  return {
    title: post.title,
    slug: post.slug,
    summary: post.summary,
    body_html: post.body_html,
    cover_url: post.cover_url,
    cover_alt: post.cover_alt,
    category_id: post.category_id ?? "",
    tags: post.tags.join(", "),
    author_name: post.author_name,
    seo_title: post.seo_title,
    seo_description: post.seo_description,
    share_image_url: post.share_image_url,
    status: live,
    scheduled_at: live === "scheduled" ? toLocalInput(post.published_at) : "",
  };
}

/** The JSON the API expects. */
export function payloadFromDraft(draft: PostDraft) {
  return {
    ...draft,
    category_id: draft.category_id || null,
    tags: draft.tags.split(",").map((t) => t.trim()).filter(Boolean),
    scheduled_at: draft.status === "scheduled" ? fromLocalInput(draft.scheduled_at) : null,
  };
}

const helpText = `mt-2 text-sm ${ui.muted}`;

export default function PostEditor({
  isNew,
  storeId,
  draft,
  setDraft,
  categories,
  busy,
  errorBox,
  previewUrl,
  wasLive,
  onSubmit,
  onBack,
}: {
  isNew: boolean;
  storeId: string;
  draft: PostDraft;
  setDraft: React.Dispatch<React.SetStateAction<PostDraft>>;
  categories: CategoryRow[];
  busy: boolean;
  errorBox: React.ReactNode;
  /** Set once the post is saved; the preview opens it in the theme. */
  previewUrl: string | null;
  /** The post is already public, so changes go live when saved. */
  wasLive: boolean;
  onSubmit: (event: React.FormEvent) => void;
  onBack: () => void;
}) {
  const [uploading, setUploading] = useState<"cover" | "share" | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const coverInput = useRef<HTMLInputElement>(null);
  const shareInput = useRef<HTMLInputElement>(null);
  const set = <K extends keyof PostDraft>(key: K, value: PostDraft[K]) => setDraft((c) => ({ ...c, [key]: value }));
  const timeZone = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "";

  async function upload(target: "cover" | "share", input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setUploading(target);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("storeId", storeId);
      const { url } = await request<{ url: string }>("/api/upload", { method: "POST", body: form });
      set(target === "cover" ? "cover_url" : "share_image_url", url);
    } catch (err) {
      setUploadError(message(err));
    } finally {
      setUploading(null);
    }
  }

  const spinner = <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none" />;
  const addPhoto = `flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#B8AEA7] bg-[#FAFAFA] text-[#6B625D] hover:border-[#141312] hover:text-[#141312] disabled:opacity-50 ${ui.focus}`;
  const address = slugify(draft.slug || draft.title);

  const photoField = (target: "cover" | "share", url: string, input: React.RefObject<HTMLInputElement | null>, empty: string) => (
    <div className="space-y-3">
      {url ? (
        <>
          <img src={url} alt="" className="aspect-[16/9] w-full rounded-lg object-cover" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={ui.button} onClick={() => input.current?.click()} disabled={Boolean(uploading)}>
              {uploading === target ? spinner : <ImagePlus aria-hidden="true" className="h-5 w-5" />}
              Replace
            </button>
            <button type="button" className={ui.button} onClick={() => set(target === "cover" ? "cover_url" : "share_image_url", "")}>
              <X aria-hidden="true" className="h-5 w-5" />
              Remove
            </button>
          </div>
        </>
      ) : (
        <button type="button" className={`${addPhoto} h-40`} onClick={() => input.current?.click()} disabled={Boolean(uploading)}>
          {uploading === target ? spinner : <ImagePlus aria-hidden="true" className="h-6 w-6" />}
          {uploading === target ? "Uploading" : empty}
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => void upload(target, e.currentTarget)}
      />
    </div>
  );

  const submitLabel =
    draft.status === "published" ? (wasLive ? "Save changes" : "Publish now") : draft.status === "scheduled" ? "Schedule post" : "Save draft";

  const statusOption = (value: PostStatus, title: string, hint: string) => (
    <label key={value} className="flex min-h-11 cursor-pointer items-start gap-3">
      <input
        type="radio"
        name="post-status"
        className={`mt-1 h-5 w-5 shrink-0 accent-[#141312] ${ui.focus}`}
        checked={draft.status === value}
        onChange={() => set("status", value)}
      />
      <span>
        <span className="block font-medium">{title}</span>
        <span className={`block text-sm ${ui.muted}`}>{hint}</span>
      </span>
    </label>
  );

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            data-own-back
            className={`inline-flex min-h-11 items-center gap-2 rounded-lg ${ui.muted} hover:text-[#141312] ${ui.focus}`}
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            All posts
          </button>
          <h1 className={ui.heading}>{isNew ? "New post" : "Edit post"}</h1>
        </div>
        {previewUrl && (
          <a href={previewUrl} target="_blank" rel="noopener noreferrer" className={ui.button}>
            <ExternalLink aria-hidden="true" className="h-4 w-4" />
            Preview
          </a>
        )}
      </div>

      <section className={`${ui.panel} space-y-5 p-4 sm:p-6`}>
        <div>
          <label htmlFor="post-title" className={ui.label}>
            Title
          </label>
          <input
            id="post-title"
            className={ui.input}
            required
            maxLength={BLOG_LIMITS.title}
            value={draft.title}
            onChange={(e) => {
              const title = e.target.value;
              setDraft((c) => ({ ...c, title, slug: slugTouched ? c.slug : slugify(title) }));
            }}
          />
        </div>
        <div>
          <label htmlFor="post-slug" className={ui.label}>
            Web address
          </label>
          <input
            id="post-slug"
            className={ui.input}
            maxLength={BLOG_LIMITS.slug}
            value={draft.slug}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug", e.target.value);
            }}
            aria-describedby="post-slug-help"
          />
          <p id="post-slug-help" className={helpText}>
            Your post opens at <span className="break-all">/blog/{address || "..."}</span>
            {wasLive && !isNew ? ". If you change it, the old address still sends visitors here." : ""}
          </p>
        </div>
        <div>
          <label htmlFor="post-summary" className={ui.label}>
            Short summary
          </label>
          <textarea
            id="post-summary"
            className={`${ui.input} min-h-24`}
            maxLength={BLOG_LIMITS.summary}
            value={draft.summary}
            onChange={(e) => set("summary", e.target.value)}
            aria-describedby="post-summary-help"
          />
          <p id="post-summary-help" className={helpText}>
            Shown on post cards and in search results. {draft.summary.length} of {BLOG_LIMITS.summary}.
          </p>
        </div>
      </section>

      <section className={`${ui.panel} space-y-4 p-4 sm:p-6`}>
        <h2 className={ui.subheading}>Cover photo</h2>
        {photoField("cover", draft.cover_url, coverInput, "Choose a photo")}
        <div>
          <label htmlFor="post-cover-alt" className={ui.label}>
            Describe the photo
          </label>
          <input
            id="post-cover-alt"
            className={ui.input}
            maxLength={BLOG_LIMITS.alt}
            value={draft.cover_alt}
            onChange={(e) => set("cover_alt", e.target.value)}
            aria-describedby="post-alt-help"
          />
          <p id="post-alt-help" className={helpText}>
            Helps people who use screen readers{draft.cover_url && !draft.cover_alt.trim() ? ". Add a short description." : "."}
          </p>
        </div>
      </section>

      <section className={`${ui.panel} p-4 sm:p-6`}>
        <RichTextField
          label="Post text"
          id="post-body"
          storeId={storeId}
          value={draft.body_html}
          onChange={(html) => set("body_html", html)}
          placeholder="Write your post here."
        />
      </section>

      <section className={`${ui.panel} space-y-5 p-4 sm:p-6`}>
        <h2 className={ui.subheading}>Details</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="post-category" className={ui.label}>
              Category
            </label>
            <select id="post-category" className={ui.input} value={draft.category_id} onChange={(e) => set("category_id", e.target.value)}>
              <option value="">Uncategorised</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="post-author" className={ui.label}>
              Author name
            </label>
            <input
              id="post-author"
              className={ui.input}
              maxLength={BLOG_LIMITS.author}
              value={draft.author_name}
              onChange={(e) => set("author_name", e.target.value)}
            />
          </div>
        </div>
        <div>
          <label htmlFor="post-tags" className={ui.label}>
            Tags (optional)
          </label>
          <input id="post-tags" className={ui.input} value={draft.tags} onChange={(e) => set("tags", e.target.value)} aria-describedby="post-tags-help" />
          <p id="post-tags-help" className={helpText}>
            Separate tags with commas. Up to {BLOG_LIMITS.tags}.
          </p>
        </div>
      </section>

      <section className={`${ui.panel} space-y-5 p-4 sm:p-6`}>
        <div>
          <h2 className={ui.subheading}>Search and sharing</h2>
          <p className={helpText}>Leave these empty to use the title, summary and cover photo.</p>
        </div>
        <div>
          <label htmlFor="post-seo-title" className={ui.label}>
            Page title
          </label>
          <input
            id="post-seo-title"
            className={ui.input}
            maxLength={BLOG_LIMITS.seoTitle}
            placeholder={draft.title}
            value={draft.seo_title}
            onChange={(e) => set("seo_title", e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="post-seo-description" className={ui.label}>
            Page description
          </label>
          <textarea
            id="post-seo-description"
            className={`${ui.input} min-h-24`}
            maxLength={BLOG_LIMITS.seoDescription}
            placeholder={draft.summary}
            value={draft.seo_description}
            onChange={(e) => set("seo_description", e.target.value)}
          />
        </div>
        <div>
          <p className={ui.label}>Share image</p>
          {photoField("share", draft.share_image_url, shareInput, "Choose a share image")}
        </div>
      </section>

      {uploadError && (
        <p role="alert" className={ui.error}>
          {uploadError}
        </p>
      )}

      <fieldset className={`${ui.panel} space-y-3 p-4 sm:p-6`}>
        <legend className="sr-only">When to publish</legend>
        <h2 className={ui.subheading} aria-hidden="true">
          Publishing
        </h2>
        {statusOption("draft", "Draft", "Only you can see it.")}
        {statusOption("published", wasLive ? "Published" : "Publish now", wasLive ? "Visitors can read it." : "Visitors can read it as soon as you save.")}
        {statusOption("scheduled", "Schedule", "It goes live by itself at the time you pick.")}
        {draft.status === "scheduled" && (
          <div className="pl-8">
            <label htmlFor="post-scheduled" className={ui.label}>
              Publish on
            </label>
            <input
              id="post-scheduled"
              type="datetime-local"
              required
              className={`${ui.input} sm:max-w-xs`}
              value={draft.scheduled_at}
              onChange={(e) => set("scheduled_at", e.target.value)}
            />
            {timeZone && <p className={helpText}>Uses your time zone ({timeZone}).</p>}
          </div>
        )}
      </fieldset>

      {errorBox}

      <div className="flex flex-wrap gap-3">
        <button type="submit" className={ui.primary} disabled={busy || Boolean(uploading)}>
          {busy && spinner}
          {submitLabel}
        </button>
        <button type="button" className={ui.button} onClick={onBack}>
          Cancel
        </button>
      </div>
    </form>
  );
}
