"use client";

import { useEffect, useState } from "react";
import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import type { SiteWords } from "@/lib/dashboard/siteWords";
import { Button } from "@/components/ui/button";
import { MousePointerClick, Save, Palette } from "lucide-react";
import { subscribeHelpVideoState } from "@/lib/theme-editor/helpVideoEvents";

const STORAGE_KEY = "pixeo-theme-editor-tour-done";

const steps = (w: SiteWords) => [
  {
    icon: Palette,
    title: "This is your page",
    body: `The middle is your ${w.site} as ${w.people} will see it. The list on the left shows each part of it.`,
  },
  {
    icon: MousePointerClick,
    title: "Pick a part to change it",
    body: "Pick a part on the left. Its settings open on the right.",
  },
  {
    icon: Save,
    title: "Press Publish when you are happy",
    body: `Your changes go live on your ${w.site} when you press Publish changes.`,
  },
] as const;

/** Three-step guided tour on the first visit to the theme editor. Skippable, shown once. */
export function FirstVisitTour({ words }: { words?: SiteWords } = {}) {
  const fallbackWords = useSiteWords();
  const STEPS = steps(words ?? fallbackWords);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  // Hidden while a help video is open. Step and open state are kept, so it returns where it was.
  const [suspended, setSuspended] = useState(false);

  useEffect(() => subscribeHelpVideoState(setSuspended), []);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) !== "1") setOpen(true);
    } catch {
      // Storage blocked: skip the tour rather than block the editor.
    }
  }, []);

  function finish() {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore
    }
    setOpen(false);
  }

  if (!open || suspended) return null;

  const current = STEPS[step];
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Editor tour"
      data-testid="editor-tour"
      className="absolute bottom-4 left-1/2 z-[60] w-[min(360px,calc(100%-2rem))] -translate-x-1/2 rounded-xl border bg-background p-5 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted">
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-xs text-muted-foreground">
            Step {step + 1} of {STEPS.length}
          </p>
          <p className="text-sm font-semibold">{current.title}</p>
          <p className="text-sm text-muted-foreground">{current.body}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={finish}>
          Skip tour
        </Button>
        <div className="flex items-center gap-2">
          {step > 0 && (
            <Button variant="outline" size="sm" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          <Button size="sm" onClick={() => (isLast ? finish() : setStep(step + 1))}>
            {isLast ? "Got it" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );
}
