"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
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

/**
 * Right-hand panel for an owner-made page in the theme editor: name, parts, explicit save, delete.
 * Saves with the same PATCH the Pages screen uses; errors stay on screen and nothing says "saved" unless the server did.
 */
export function OwnerPagePanel({
  storeId,
  page,
  pageChoices,
  onSaved,
  onDeleted,
}: {
  storeId: string;
  page: OwnerPageRow;
  pageChoices: PageChoice[];
  onSaved: (page: OwnerPageRow) => void;
  onDeleted: (pageId: string) => void;
}) {
  const initialParts = (Array.isArray(page.content_json) ? page.content_json : []) as Part[];
  const [title, setTitle] = useState(page.title);
  const [parts, setParts] = useState<Part[]>(initialParts);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Another page was picked: start from its saved content.
  useEffect(() => {
    setTitle(page.title);
    setParts((Array.isArray(page.content_json) ? page.content_json : []) as Part[]);
    setState("idle");
    setError(null);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.id]);

  async function save() {
    if (state === "saving") return;
    if (!title.trim()) {
      setState("error");
      setError("Give your page a name.");
      return;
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
        return;
      }
      setState("saved");
      setDirty(false);
      onSaved(json.page as OwnerPageRow);
    } catch {
      setState("error");
      setError("We could not reach the server, so nothing was saved. Check your connection and try again.");
    }
  }

  async function remove() {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/pages/${page.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.error || "We could not delete this page. It is still there.");
        setState("error");
        setConfirmDelete(false);
        setDeleting(false);
        return;
      }
      setConfirmDelete(false);
      setDeleting(false);
      onDeleted(page.id);
    } catch {
      setError("We could not reach the server, so the page was not deleted.");
      setState("error");
      setConfirmDelete(false);
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="owner-page-panel">
      <div>
        <h2 className="text-sm font-semibold">Page content</h2>
        <p className="mt-1 text-xs text-muted-foreground">Your own page at /{page.slug}. Save to show changes in the preview.</p>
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

      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-2 border-t bg-background px-4 py-3">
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
          <Button type="button" size="sm" onClick={save} disabled={state === "saving" || !dirty} data-testid="owner-page-save">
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
              The page and its content are removed from your site. Menu links to it will stop working. This cannot be undone.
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
}
