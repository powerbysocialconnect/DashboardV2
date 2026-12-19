"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ui } from "@/components/dashboard/dashboard-shell";
import { addPageToMenu, type MenuPlace } from "@/lib/dashboard/menusClient";

/** Shown after a page goes live: ask once if it should appear in the header or footer menu. */
export function AddToMenuDialog({
  open,
  onOpenChange,
  storeId,
  page,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storeId: string;
  page: { id: string; title: string };
  onDone?: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState<MenuPlace | null>(null);

  async function add(place: MenuPlace) {
    setBusy(place);
    const result = await addPageToMenu(storeId, place, page);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error || "Could not add it to the menu.");
      return;
    }
    toast.success(place === "header" ? "Added to your header menu." : "Added to your footer menu.");
    await onDone?.();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add &ldquo;{page.title}&rdquo; to a menu?</DialogTitle>
          <DialogDescription>
            Your page is live, but visitors can only find it if it is linked somewhere. Pick where it should appear.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <button type="button" className={ui.primary} disabled={busy !== null} onClick={() => void add("header")}>
            {busy === "header" && <Loader2 className="h-4 w-4 animate-spin" />}
            Add to Header menu
          </button>
          <button type="button" className={ui.button} disabled={busy !== null} onClick={() => void add("footer")}>
            {busy === "footer" && <Loader2 className="h-4 w-4 animate-spin" />}
            Add to Footer menu
          </button>
          <button type="button" className={ui.button} onClick={() => onOpenChange(false)}>
            Not now
          </button>
        </div>
        <p className="text-sm text-[#6B625D]">
          You can change this any time in{" "}
          <Link href="/dashboard/navigation" className="font-medium underline underline-offset-4">
            Menus
          </Link>
          .
        </p>
      </DialogContent>
    </Dialog>
  );
}
