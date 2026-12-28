"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImagePlus, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { createClient } from "@/lib/supabase/client";
import { ui } from "@/components/dashboard/dashboard-shell";
import { cn } from "@/lib/utils";
import RichTextField from "@/components/dashboard/RichTextField";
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
import { PROJECT_LIMITS, slugify, type ProjectInput, type ProjectPhoto, type ProjectRow } from "@/lib/portfolio/model";

const EMPTY: ProjectInput = {
  title: "",
  slug: "",
  category: "",
  subtitle: "",
  cover_url: "",
  body_html: "",
  gallery: [],
  is_visible: false,
};

const iconButton = `inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#E5E0DA] bg-white hover:bg-[#F5F3F1] disabled:cursor-not-allowed disabled:opacity-40 ${ui.focus}`;

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Something went wrong. Please try again.");
  return json as T;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const message = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

export default function DashboardProjectsPage() {
  const [storeId, setStoreId] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** null = the list; "new" or a project id = the form. */
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<ProjectInput>(EMPTY);
  const [deleting, setDeleting] = useState<ProjectRow | null>(null);

  const base = `/api/dashboard/stores/${storeId}/projects`;

  const load = useCallback(async (id: string) => {
    const json = await request<{ projects: ProjectRow[] }>(`/api/dashboard/stores/${id}/projects`);
    setProjects(json.projects);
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
          .select("id")
          .eq(...(await activeStoreFilter(user.id)))
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!store?.id) return;
        setStoreId(store.id);
        await load(store.id);
      } catch (err) {
        setError(message(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [load]);

  /** Runs a change, then re-reads the list so it always shows what is saved. */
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

  function open(project: ProjectRow | null) {
    setError(null);
    setEditing(project ? project.id : "new");
    setDraft(project ? { ...EMPTY, ...project } : EMPTY);
    window.scrollTo({ top: 0 });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const ok = await change(() =>
      editing === "new"
        ? request(base, jsonInit("POST", draft))
        : request(`${base}/${editing}`, jsonInit("PATCH", draft))
    );
    if (ok) {
      setEditing(null);
      window.scrollTo({ top: 0 });
    }
  }

  function move(index: number, by: -1 | 1) {
    const ids = projects.map((p) => p.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    void change(() => request(`${base}/order`, jsonInit("PUT", { ids })));
  }

  const toggleVisible = (project: ProjectRow) =>
    change(() => request(`${base}/${project.id}`, jsonInit("PATCH", { is_visible: !project.is_visible })));

  const errorBox = error && (
    <p role="alert" className="rounded-lg border border-[#E7B4B4] bg-[#FDF3F3] px-4 py-3 text-[#8A1F1F]">
      {error}
    </p>
  );

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading projects">
        <div className={`h-10 w-48 ${ui.skeleton}`} />
        <div className={`h-24 ${ui.skeleton}`} />
        <div className={`h-24 ${ui.skeleton}`} />
      </div>
    );
  }

  if (editing) {
    return (
      <ProjectForm
        isNew={editing === "new"}
        storeId={storeId!}
        draft={draft}
        setDraft={setDraft}
        categories={[...new Set(projects.map((p) => p.category).filter(Boolean))]}
        busy={busy}
        errorBox={errorBox}
        onSubmit={save}
        onBack={() => {
          setError(null);
          setEditing(null);
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={ui.heading}>Projects</h1>
          <p className={`mt-1 ${ui.muted}`}>The work shown on your site, in the order listed here.</p>
        </div>
        <button type="button" className={ui.primary} onClick={() => open(null)} disabled={!storeId}>
          <Plus aria-hidden="true" className="h-5 w-5" />
          Add project
        </button>
      </div>
      {errorBox}

      {projects.length === 0 ? (
        !error && (
          <div className={`${ui.panel} px-6 py-14 text-center`}>
            <h2 className={ui.subheading}>No projects yet</h2>
            <p className={`mx-auto mt-2 max-w-md ${ui.muted}`}>
              Add your first one with a title, a cover photo and a few pictures. It stays hidden until you
              choose to show it.
            </p>
          </div>
        )
      ) : (
        <ul className={`${ui.panel} divide-y divide-[#E5E0DA]`}>
          {projects.map((project, index) => (
            <li key={project.id} className="flex flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-4">
                {project.cover_url ? (
                  <img
                    src={project.cover_url}
                    alt=""
                    className="h-16 w-20 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span className="flex h-16 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#B8AEA7] text-[#756D67]">
                    <ImagePlus aria-hidden="true" className="h-5 w-5" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="break-words font-semibold leading-snug">{project.title}</p>
                  <p className={`mt-1 flex flex-wrap items-center gap-x-3 text-sm ${ui.muted}`}>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${project.is_visible ? "bg-[#2F7A4B]" : "bg-[#B8AEA7]"}`}
                      />
                      {project.is_visible ? "Shown on site" : "Hidden"}
                    </span>
                    {project.category && <span>{project.category}</span>}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 md:flex md:flex-wrap">
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move ${project.title} up`}
                  onClick={() => move(index, -1)}
                  disabled={busy || index === 0}
                >
                  <ArrowUp aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move ${project.title} down`}
                  onClick={() => move(index, 1)}
                  disabled={busy || index === projects.length - 1}
                >
                  <ArrowDown aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={cn(ui.button, "px-2 md:min-w-20 md:px-4")}
                  onClick={() => void toggleVisible(project)}
                  disabled={busy}
                >
                  {project.is_visible ? "Hide" : "Show"}
                </button>
                <button type="button" className={cn(ui.button, "px-2 md:px-4")} onClick={() => open(project)} disabled={busy}>
                  <Pencil aria-hidden="true" className="h-4 w-4" />
                  Edit
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Delete ${project.title}`}
                  onClick={() => setDeleting(project)}
                  disabled={busy}
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={Boolean(deleting)} onOpenChange={(isOpen) => !isOpen && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this project?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.title} will be removed from your site for good. To take it down for now, use Hide
              instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = deleting;
                if (target) void change(() => request(`${base}/${target.id}`, { method: "DELETE" }));
              }}
            >
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ProjectForm({
  isNew,
  storeId,
  draft,
  setDraft,
  categories,
  busy,
  errorBox,
  onSubmit,
  onBack,
}: {
  isNew: boolean;
  storeId: string;
  draft: ProjectInput;
  setDraft: React.Dispatch<React.SetStateAction<ProjectInput>>;
  categories: string[];
  busy: boolean;
  errorBox: React.ReactNode;
  onSubmit: (event: React.FormEvent) => void;
  onBack: () => void;
}) {
  const [uploading, setUploading] = useState<"cover" | "gallery" | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const set = <K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const room = PROJECT_LIMITS.galleryMax - draft.gallery.length;

  async function upload(target: "cover" | "gallery", input: HTMLInputElement) {
    const files = Array.from(input.files || []);
    input.value = "";
    if (!files.length) return;
    setUploading(target);
    setUploadError(null);
    try {
      for (const file of files.slice(0, target === "cover" ? 1 : room)) {
        const form = new FormData();
        form.append("file", file);
        form.append("storeId", storeId);
        const { url } = await request<{ url: string }>("/api/upload", { method: "POST", body: form });
        setDraft((current) =>
          target === "cover"
            ? { ...current, cover_url: url }
            : {
                ...current,
                gallery: [...current.gallery, { url, alt: "" }].slice(0, PROJECT_LIMITS.galleryMax),
              }
        );
      }
      if (target === "gallery" && files.length > room) {
        setUploadError(`The gallery holds ${PROJECT_LIMITS.galleryMax} photos, so the extra ones were left out.`);
      }
    } catch (err) {
      setUploadError(message(err));
    } finally {
      setUploading(null);
    }
  }

  const setPhoto = (index: number, patch: Partial<ProjectPhoto>) =>
    set(
      "gallery",
      draft.gallery.map((p, i) => (i === index ? { ...p, ...patch } : p))
    );

  const movePhoto = (index: number, by: -1 | 1) => {
    const gallery = [...draft.gallery];
    [gallery[index], gallery[index + by]] = [gallery[index + by], gallery[index]];
    set("gallery", gallery);
  };

  const spinner = <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none" />;
  const addPhoto = `flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#B8AEA7] bg-[#FAFAFA] text-[#6B625D] hover:border-[#141312] hover:text-[#141312] disabled:opacity-50 ${ui.focus}`;

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          data-own-back
          className={`inline-flex min-h-11 items-center gap-2 rounded-lg ${ui.muted} hover:text-[#141312] ${ui.focus}`}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          All projects
        </button>
        <h1 className={ui.heading}>{isNew ? "New project" : "Edit project"}</h1>
      </div>

      <section className={`${ui.panel} space-y-5 p-4 sm:p-6`}>
        <div>
          <label htmlFor="project-title" className={ui.label}>
            Title
          </label>
          <input
            id="project-title"
            className={ui.input}
            required
            maxLength={PROJECT_LIMITS.title}
            value={draft.title}
            onChange={(e) => set("title", e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="project-subtitle" className={ui.label}>
            Short subtitle
          </label>
          <input
            id="project-subtitle"
            className={ui.input}
            maxLength={PROJECT_LIMITS.subtitle}
            value={draft.subtitle}
            onChange={(e) => set("subtitle", e.target.value)}
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="project-category" className={ui.label}>
              Category
            </label>
            <input
              id="project-category"
              className={ui.input}
              list="project-categories"
              maxLength={PROJECT_LIMITS.category}
              value={draft.category}
              onChange={(e) => set("category", e.target.value)}
            />
            <datalist id="project-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="project-slug" className={ui.label}>
              Web address
            </label>
            <input
              id="project-slug"
              className={ui.input}
              maxLength={PROJECT_LIMITS.slug}
              placeholder={slugify(draft.title)}
              value={draft.slug}
              onChange={(e) => set("slug", e.target.value)}
              aria-describedby="project-slug-help"
            />
            <p id="project-slug-help" className={`mt-2 text-sm ${ui.muted}`}>
              Your project opens at{" "}
              <span className="break-all">/work/{slugify(draft.slug || draft.title)}</span>
            </p>
          </div>
        </div>
      </section>

      <section className={`${ui.panel} space-y-4 p-4 sm:p-6`}>
        <h2 className={ui.subheading}>Cover photo</h2>
        {draft.cover_url ? (
          <div className="space-y-3">
            <img src={draft.cover_url} alt="Cover" className="aspect-[16/9] w-full rounded-lg object-cover" />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={ui.button}
                onClick={() => coverInput.current?.click()}
                disabled={Boolean(uploading)}
              >
                {uploading === "cover" ? spinner : <ImagePlus aria-hidden="true" className="h-5 w-5" />}
                Replace
              </button>
              <button type="button" className={ui.button} onClick={() => set("cover_url", "")}>
                <X aria-hidden="true" className="h-5 w-5" />
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={`${addPhoto} h-40`}
            onClick={() => coverInput.current?.click()}
            disabled={Boolean(uploading)}
          >
            {uploading === "cover" ? spinner : <ImagePlus aria-hidden="true" className="h-6 w-6" />}
            {uploading === "cover" ? "Uploading" : "Choose a photo"}
          </button>
        )}
        <input
          ref={coverInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => void upload("cover", e.currentTarget)}
        />
      </section>

      <section className={`${ui.panel} p-4 sm:p-6`}>
        <RichTextField
          label="The project"
          id="project-body"
          storeId={storeId}
          value={draft.body_html}
          onChange={(html) => set("body_html", html)}
          placeholder="What was the brief, what did you do, how did it turn out?"
        />
      </section>

      <section className={`${ui.panel} space-y-4 p-4 sm:p-6`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className={ui.subheading}>Gallery</h2>
          <p className={`text-sm ${ui.muted}`}>
            {draft.gallery.length} of {PROJECT_LIMITS.galleryMax} photos
          </p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {draft.gallery.map((photo, index) => (
            <li key={`${photo.url}-${index}`} className="space-y-2">
              <img src={photo.url} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
              <input
                className={ui.input}
                aria-label={`Description of photo ${index + 1}`}
                placeholder="Describe the photo (helps screen readers)"
                maxLength={PROJECT_LIMITS.alt}
                value={photo.alt}
                onChange={(e) => setPhoto(index, { alt: e.target.value })}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move photo ${index + 1} earlier`}
                  onClick={() => movePhoto(index, -1)}
                  disabled={index === 0}
                >
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move photo ${index + 1} later`}
                  onClick={() => movePhoto(index, 1)}
                  disabled={index === draft.gallery.length - 1}
                >
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={`${iconButton} ml-auto`}
                  aria-label={`Remove photo ${index + 1}`}
                  onClick={() =>
                    set(
                      "gallery",
                      draft.gallery.filter((_, i) => i !== index)
                    )
                  }
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
          {room > 0 && (
            <li>
              <button
                type="button"
                className={`${addPhoto} aspect-[4/3]`}
                onClick={() => galleryInput.current?.click()}
                disabled={Boolean(uploading)}
              >
                {uploading === "gallery" ? spinner : <ImagePlus aria-hidden="true" className="h-6 w-6" />}
                {uploading === "gallery" ? "Uploading" : "Add photos"}
              </button>
            </li>
          )}
        </ul>
        <input
          ref={galleryInput}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => void upload("gallery", e.currentTarget)}
        />
      </section>

      {uploadError && (
        <p role="alert" className={ui.error}>
          {uploadError}
        </p>
      )}

      <section className={`${ui.panel} p-4 sm:p-6`}>
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className={`mt-1 h-5 w-5 shrink-0 accent-[#141312] ${ui.focus}`}
            checked={draft.is_visible}
            onChange={(e) => set("is_visible", e.target.checked)}
          />
          <span>
            <span className="block font-medium">Show on site</span>
            <span className={`block text-sm ${ui.muted}`}>
              Needs a cover photo and at least one gallery photo. Leave off while you are still working on it.
            </span>
          </span>
        </label>
      </section>

      {errorBox}

      <div className="flex flex-wrap gap-3">
        <button type="submit" className={ui.primary} disabled={busy || Boolean(uploading)}>
          {busy && spinner}
          Save project
        </button>
        <button type="button" className={ui.button} onClick={onBack}>
          Cancel
        </button>
      </div>
    </form>
  );
}
