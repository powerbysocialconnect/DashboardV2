"use client";

import React, { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { Eye, EyeOff, Loader2, Trash2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PartsEditor, type PageChoice } from "@/components/dashboard/pages/PartsEditor";
import type { Part } from "@/components/dashboard/pages/parts/shared";
import type { OwnerPageRow } from "@/lib/themes/ownerPageStarts";
import { applyMenuCleanup, planMenuCleanup } from "@/lib/dashboard/menusClient";

/** What the editor can ask the panel to do (used by the "unsaved changes" question). */
export interface OwnerPagePanelHandle {
  /** Saves the page. Resolves true only when the server saved it. */
  save: () => Promise<boolean>;
  /** Throws away unsaved edits and shows the saved page again. */
  discard: () => void;
}

/**
 * Right-hand panel for an owner-made page in the theme editor: name, parts, explicit save, delete.
 * Saves with the same PATCH the Pages screen uses; errors stay on screen and nothing says "saved" unless the server did.
 */
export const OwnerPagePanel = forwardRef<OwnerPagePanelHandle, {
  storeId: string;
  page: OwnerPageRow;
  pageChoices: PageChoice[];
  onSaved: (page: OwnerPageRow) => void;
  /** `menuNote` is set when the page is gone but its menu link could not be removed. */
  onDeleted: (pageId: string, menuNote?: string) => void;
  /** Tells the editor whether this page has edits that are not saved yet. */
  onDirtyChange?: (dirty: boolean) => void;
}>(function OwnerPagePanel({ storeId, page, pageChoices, onSaved, onDeleted, onDirtyChange }, ref) {
  const initialParts = (Array.isArray(page.content_json) ? page.content_json : []) as Part[];
  const [title, setTitle] = useState(page.title);
  const [parts, setParts] = useState<Part[]>(initialParts);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [visibilityBusy, setVisibilityBusy] = useState(false);
  const isPublished = page.is_published === true;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  // Leaving the panel (another tab, page deleted) means nothing is pending any more.
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  // Another page was picked: start from its saved content.
  useEffect(() => {
    setTitle(page.title);
    setParts((Array.isArray(page.content_json) ? page.content_json : []) as Part[]);
    setState("idle");
    setError(null);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.id]);

  async function save(): Promise<boolean> {
    if (state === "saving") return false;
    if (!title.trim()) {
      setState("error");
      setError("Give your page a name.");
      return false;
    }
    setState("saving");
    setError(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/pages/${page.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), sections: parts }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.page) {
        setState("error");
        setError(json?.error || "We could not save this page. Your changes are still here.");
        return false;
      }
      setState("saved");
      setDirty(false);
      onSaved(json.page as OwnerPageRow);
      return true;
    } catch {
      setState("error");
      setError("We could not reach the server, so nothing was saved. Check your connection and try again.");
      return false;
    }
  }

  useImperativeHandle(ref, () => ({
    save,
    discard: () => {
      setTitle(page.title);
      setParts((Array.isArray(page.content_json) ? page.content_json : []) as Part[]);
      setState("idle");
      setError(null);
      setDirty(false);
    },
  }));

  /** Show the page to visitors, or hide it again. Only the saved version goes live. */
  async function setPublished(next: boolean) {
    if (visibilityBusy) return;
    setVisibilityBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/pages/${page.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_published: next }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.page) {
        setState("error");
        setError(json?.error || (next ? "We could not show this page to visitors. It is still hidden." : "We could not hide this page. It is still visible."));
      } else {
        onSaved(json.page as OwnerPageRow);
      }
    } catch {
      setState("error");
      setError("We could not reach the server, so the page was not changed. Check your connection and try again.");
    }
    setVisibilityBusy(false);
  }

  async function remove() {
    setDeleting(true);
    setError(null);
    try {
      // Work out the menu clean-up first: after the delete the links may no longer say which page they were for.
      const plan = await planMenuCleanup(storeId, page.id);
      const res = await fetch(`/api/dashboard/stores/${storeId}/pages/${page.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.error || "We could not delete this page. It is still there.");
        setState("error");
        setConfirmDelete(false);
        setDeleting(false);
        return;
      }
      let menuNote: string | undefined;
      if (plan === null) {
        menuNote = "We could not read your menus, so a link to this page may still be there. Check Online Store > Menus.";
      } else if (plan.length > 0) {
        const cleaned = await applyMenuCleanup(storeId, plan);
        if (!cleaned.ok) menuNote = `${cleaned.error ?? "We could not update your menu."} Remove the link under Online Store > Menus.`;
      }
      setConfirmDelete(false);
      setDeleting(false);
      onDeleted(page.id, menuNote);
    } catch {
      setError("We could not reach the server, so the page was not deleted.");
      setState("error");
      setConfirmDelete(false);
      setDeleting(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col gap-4" data-testid="owner-page-panel">
      <div>
        <h2 className="text-sm font-semibold">Page content</h2>
        <p className="mt-1 text-xs text-muted-foreground">Your own page at /{page.slug}. Save to show changes in the preview.</p>
      </div>

      <div
        data-testid="owner-page-visibility"
        data-published={isPublished ? "true" : "false"}
        className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2.5 ${isPublished ? "" : "bg-muted/50"}`}
      >
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            {isPublished ? <Eye className="h-4 w-4 shrink-0" /> : <EyeOff className="h-4 w-4 shrink-0" />}
            {isPublished ? "Visible to visitors" : "Hidden from visitors"}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isPublished
              ? "Anyone with the address can open this page."
              : "Only you can see it until you show it to visitors."}
          </p>
          {dirty && <p className="mt-0.5 text-xs text-muted-foreground">Save your edits first. Only the saved page is shown to visitors.</p>}
        </div>
        <Button
          type="button"
          size="sm"
          variant={isPublished ? "outline" : "default"}
          onClick={() => void setPublished(!isPublished)}
          disabled={visibilityBusy || dirty || state === "saving"}
          data-testid="owner-page-visibility-toggle"
          className="shrink-0"
        >
          {visibilityBusy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
          {isPublished ? "Hide page" : "Show to visitors"}
        </Button>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="owner-page-title">Page name</Label>
        <Input
          id="owner-page-title"
          value={title}
          maxLength={100}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
            setState("idle");
          }}
        />
      </div>

      <PartsEditor
        parts={parts}
        storeId={storeId}
        pages={pageChoices}
        onChange={(next) => {
          setParts(next);
          setDirty(true);
          setState("idle");
        }}
      />

      {error && (
        <p role="alert" data-testid="owner-page-error" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
          {error}
        </p>
      )}

      <div data-save-bar className="sticky bottom-0 z-10 -mx-4 -mb-4 lg:-bottom-4 mt-auto flex items-center justify-between gap-2 border-t bg-background px-4 py-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} disabled={deleting} className="text-red-700 hover:text-red-800">
          <Trash2 className="mr-1.5 h-4 w-4" />
          Delete page
        </Button>
        <div className="flex items-center gap-2">
          {state === "saved" && !dirty && (
            <span role="status" className="text-xs text-muted-foreground">
              Saved
            </span>
          )}
          <Button type="button" size="sm" onClick={() => void save()} disabled={state === "saving" || !dirty} data-testid="owner-page-save">
            {state === "saving" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Save page
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={(o) => (deleting ? undefined : setConfirmDelete(o))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{page.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The page and its content are removed from your site, and its link is taken out of your menus. Every other link stays. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Keep page</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void remove();
              }}
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete page"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
});
