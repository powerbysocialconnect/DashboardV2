"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Lock, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  classifyStallLooksResponse,
  MAX_SAVED_STALL_LOOKS,
  STALL_LOOKS_SETUP_REQUIRED_NOTE,
  type SavedStallLook,
} from "@/lib/stalls/look";
import "./stall-editor.css";
import type { LockedStallControl } from "@/lib/stalls/editor";
import type { ThemeTokenDefinition } from "@/lib/themes/types";
import { useStallSay } from "@/components/stalls/useActiveStall";

function PlanTag({ plan }: { plan: LockedStallControl["plan"] }) {
  return <span className="rounded-full border px-2 py-0.5 text-[11px] font-semibold">{plan}</span>;
}

/** Controls the plan does not include: in view, locked, with the plan that opens them. */
export function StallLockedControls({ locked }: { locked: LockedStallControl[] }) {
  if (locked.length === 0) return null;
  const plans = Array.from(new Set(locked.map((l) => l.plan)));
  return (
    <div className="rounded-lg border bg-muted/40 p-3" data-testid="stall-locked-controls">
      <ul className="space-y-2">
        {locked.map((item) => (
          <li key={item.label} className="flex items-center gap-2 text-sm text-muted-foreground">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{item.label}</span>
            <PlanTag plan={item.plan} />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-x-4">
        {plans.map((plan) => (
          <Link
            key={plan}
            href={`/dashboard/stall/plan?plan=${plan.toLowerCase()}`}
            className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
          >
            Upgrade to {plan}
          </Link>
        ))}
      </div>
    </div>
  );
}

export function StallSettingsLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">
      {children}
    </Link>
  );
}

/** Plus and Pro: keep your own look to use again, or go back to the theme. Nothing goes live until Publish. */
export function StallLooksPanel({
  storeId,
  themeCode,
  tokens,
  values,
  onApply,
}: {
  storeId: string;
  themeCode: string;
  tokens: ThemeTokenDefinition[];
  values: Record<string, unknown>;
  onApply: (next: Record<string, string>) => void;
}) {
  const say = useStallSay();
  const endpoint = `/api/dashboard/stores/${storeId}/stall-settings`;
  const [looks, setLooks] = useState<SavedStallLook[] | null>(null);
  const [loadState, setLoadState] = useState<"ready" | "setup_required" | "failed">("ready");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "reset" } | { kind: "delete"; look: SavedStallLook } | null>(null);

  useEffect(() => {
    let active = true;
    fetch(endpoint)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!active) return;
        const result = classifyStallLooksResponse(res.status, data);
        if (result.kind === "ready") {
          setLooks(result.looks);
          setLoadState("ready");
          return;
        }
        setLoadState(result.kind);
      })
      .catch(() => {
        if (active) setLoadState("failed");
      });
    return () => {
      active = false;
    };
  }, [endpoint]);

  async function store(next: SavedStallLook[], done: string) {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved_looks: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNote(data.error || "We could not save that. Please try again.");
        return false;
      }
      setLooks(next);
      setNote(done);
      return true;
    } catch {
      setNote("We could not save that. Check your connection and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const defaults = Object.fromEntries(tokens.map((t) => [t.key, t.defaultValue ?? ""]));
  const mine = (looks ?? []).filter((l) => l.themeCode === themeCode);
  const full = (looks ?? []).length >= MAX_SAVED_STALL_LOOKS;

  async function saveLook() {
    const label = name.trim();
    if (!looks || !label) return;
    const look: SavedStallLook = {
      id: crypto.randomUUID(),
      name: label.slice(0, 40),
      themeCode,
      tokens: Object.fromEntries(tokens.map((t) => [t.key, String(values[t.key] ?? t.defaultValue ?? "")])),
    };
    if (await store([...looks, look], `Saved "${look.name}".`)) setName("");
  }

  return (
    <div className="space-y-3 rounded-lg border bg-background p-3" data-testid="stall-looks">
      <div>
        <p className="text-sm font-medium">Your looks</p>
        <p className="text-xs text-muted-foreground">Save the colours, fonts and styles you have now, and use them again later.</p>
      </div>
      {loadState === "setup_required" ? (
        <p className="text-sm text-muted-foreground" data-testid="stall-looks-setup-required">
          {STALL_LOOKS_SETUP_REQUIRED_NOTE}
        </p>
      ) : loadState === "failed" ? (
        <p role="alert" className="text-sm text-red-800">
          We could not load your saved looks. Reload the page to try again.
        </p>
      ) : (
        <>
          {mine.length > 0 && (
            <ul className="space-y-1">
              {mine.map((look) => (
                <li key={look.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    className="min-h-11 min-w-0 flex-1 truncate rounded-md border px-3 text-left text-sm font-medium hover:bg-muted/60"
                    onClick={() => {
                      onApply({ ...defaults, ...look.tokens });
                      setNote(`"${look.name}" ${say("is in the preview. Publish to put it on your stall.")}`);
                    }}
                  >
                    {look.name}
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 shrink-0"
                    aria-label={`Delete ${look.name}`}
                    disabled={busy}
                    onClick={() => setConfirm({ kind: "delete", look })}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {full ? (
            <p className="text-sm text-muted-foreground">You have {MAX_SAVED_STALL_LOOKS} saved looks. Delete one to save another.</p>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="stall-look-name" className="text-xs">
                Name this look
              </Label>
              <div className="flex gap-2">
                <Input id="stall-look-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
                <Button type="button" variant="outline" className="h-11 shrink-0" disabled={busy || !looks || !name.trim()} onClick={() => void saveLook()}>
                  Save look
                </Button>
              </div>
            </div>
          )}
        </>
      )}
      {loadState !== "setup_required" && (
        <>
          <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
            {note}
          </p>
          <Button type="button" variant="ghost" className="h-11 px-2 text-sm" onClick={() => setConfirm({ kind: "reset" })}>
            <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
            Reset to the theme
          </Button>
        </>
      )}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "delete" ? `Delete "${confirm.look.name}"?` : "Go back to the theme's own look?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "delete"
                ? say("Your stall stays as it is. Only the saved look is removed.")
                : say("Colours, fonts, styles and the page background go back to the theme. Your words, photos and items stay. Nothing changes on your stall until you publish.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirm?.kind === "delete") {
                  void store((looks ?? []).filter((l) => l.id !== confirm.look.id), "Look deleted.");
                } else {
                  onApply(defaults);
                  setNote(say("The theme's look is in the preview. Publish to put it on your stall."));
                }
                setConfirm(null);
              }}
            >
              {confirm?.kind === "delete" ? "Delete look" : "Reset look"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
