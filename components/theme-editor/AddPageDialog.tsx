"use client";

import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addPageToMenu } from "@/lib/dashboard/menusClient";
import {
  PAGE_STARTS,
  addPageErrorMessage,
  addPageFormError,
  createPageBody,
  suggestedSlug,
  type OwnerPageRow,
  type SiteWord,
  type PageStartKind,
} from "@/lib/themes/ownerPageStarts";

/**
 * "Add page" dialog of the theme editor. It sends the same create request as Online Store > Pages,
 * so the plan limit, address checks and part cleaning are the server's. A failure is shown in the
 * dialog and nothing is reported as created.
 */
export function AddPageDialog({
  open,
  onOpenChange,
  storeId,
  blockedSlugs,
  siteWord = "site",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storeId: string;
  /** Web addresses the theme's own pages use; a new page cannot take one. */
  blockedSlugs?: readonly string[];
  /** "website", "store" or "site" (type unknown), for plain messages. */
  siteWord?: SiteWord;
  /** Called once the page exists. `menuNote` is set when the page was made but the menu link failed. */
  onCreated: (page: OwnerPageRow, menuNote: string | null) => void;
}) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [start, setStart] = useState<PageStartKind>("text");
  const [addToMenu, setAddToMenu] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setSlug("");
    setSlugTouched(false);
    setStart("text");
    setAddToMenu(true);
    setBusy(false);
    setError(null);
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const input = { name, slug, start, addToMenu };
    const formError = addPageFormError(input, blockedSlugs);
    if (formError) {
      setError(formError);
      return;
    }
    setBusy(true);
    setError(null);
    let res: Response;
    try {
      res = await fetch(`/api/dashboard/stores/${storeId}/pages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createPageBody(input)),
      });
    } catch {
      setBusy(false);
      setError(addPageErrorMessage({ networkFailed: true }));
      return;
    }
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.page?.id) {
      setBusy(false);
      setError(addPageErrorMessage({ status: res.status, json }, siteWord));
      return;
    }
    const page = json.page as OwnerPageRow;
    let menuNote: string | null = null;
    if (addToMenu) {
      const menu = await addPageToMenu(storeId, "header", { id: page.id, title: page.title || name.trim() });
      if (!menu.ok) menuNote = menu.error || "The page was created, but it could not be added to the menu.";
    }
    setBusy(false);
    onCreated(page, menuNote);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (busy ? undefined : onOpenChange(next))}>
      <DialogContent className="max-w-md" data-testid="add-page-dialog">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>Add a page</DialogTitle>
            <DialogDescription>
              It opens here straight away, with sample content for you to replace. Only you can see it until you show it to visitors.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="add-page-name">Page name</Label>
            <Input
              id="add-page-name"
              value={name}
              autoFocus
              maxLength={120}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(suggestedSlug(e.target.value));
              }}
              placeholder="For example, Prices"
              aria-describedby={error ? "add-page-error" : undefined}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-page-slug">Web address</Label>
            <Input
              id="add-page-slug"
              value={slug}
              maxLength={80}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
              placeholder="prices"
              className="font-mono text-sm"
            />
            <p className="text-[11px] text-muted-foreground">Your page will live at /{slug || "address"}</p>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium leading-none">Starting layout</legend>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Starting layout">
              {PAGE_STARTS.map((s) => (
                <button
                  key={s.kind}
                  type="button"
                  role="radio"
                  aria-checked={start === s.kind}
                  onClick={() => setStart(s.kind)}
                  className={`min-h-[44px] rounded-md border px-2 py-2 text-left text-sm transition-colors ${
                    start === s.kind ? "border-foreground bg-secondary font-semibold" : "hover:bg-muted/60"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">{PAGE_STARTS.find((s) => s.kind === start)?.hint}</p>
          </fieldset>

          <div className="flex items-center gap-2">
            <Checkbox id="add-page-menu" checked={addToMenu} onCheckedChange={(v) => setAddToMenu(v === true)} />
            <Label htmlFor="add-page-menu" className="text-sm font-normal">
              Add to menu
            </Label>
          </div>
          {addToMenu && (
            <p className="-mt-2 text-[11px] text-muted-foreground">The link appears in your menu once you show the page to visitors.</p>
          )}

          {error && (
            <p
              id="add-page-error"
              role="alert"
              data-testid="add-page-error"
              className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"
            >
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy} data-testid="add-page-submit">
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create page
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
