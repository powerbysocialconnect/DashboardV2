"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
import type { InstallMode } from "@/lib/dashboard/homeScreen";

export type HomeScreenVariant = "store" | "stall";

const ICON = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;

type Step = { key: string; text: ReactNode };

function stepsFor(mode: InstallMode): { steps: Step[]; note?: string } {
  if (mode === "ios-steps") {
    return {
      steps: [
        {
          key: "share",
          text: (
            <>
              Tap the Share icon <Share {...ICON} className="pc-hs-inline-icon" /> in your browser's toolbar. If you can't see it, tap the three dots first.
            </>
          ),
        },
        {
          key: "add",
          text: (
            <>
              Scroll down and tap{" "}
              <span className="pc-hs-nowrap">
                <SquarePlus {...ICON} className="pc-hs-inline-icon" /> <strong>Add to Home Screen</strong>
              </span>
              .
            </>
          ),
        },
        { key: "confirm", text: <>Tap <strong>Add</strong>. PixeoCommerce now opens full screen from your home screen.</> },
      ],
      note: "iPhones don't allow a one tap install, so this has to be done by hand.",
    };
  }
  return {
    steps: [
      {
        key: "menu",
        text: (
          <>
            Tap the three dots <EllipsisVertical {...ICON} className="pc-hs-inline-icon" /> in the corner of your browser.
          </>
        ),
      },
      { key: "add", text: <>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</> },
      { key: "confirm", text: <>Confirm. PixeoCommerce now opens full screen from your home screen.</> },
    ],
    note: "Your browser didn't offer the one tap install, so use its menu instead.",
  };
}

export function HomeScreenSheet({
  mode,
  variant,
  onClose,
}: {
  mode: InstallMode;
  variant: HomeScreenVariant;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    // Removing the dialog from the page closes it; closing it here would fire onClose and shut the sheet again.
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const unsupported = mode === "unsupported";
  const { steps, note } = unsupported ? { steps: [], note: undefined } : stepsFor(mode);

  return (
    <dialog
      ref={ref}
      className="pc-hs-sheet"
      data-variant={variant}
      aria-labelledby="pc-hs-sheet-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pc-hs-sheet-body">
        <div className="pc-hs-sheet-head">
          <h2 id="pc-hs-sheet-title">Add to Home Screen</h2>
          <button type="button" className="pc-hs-icon-btn" aria-label="Close" onClick={onClose}>
            <X {...ICON} />
          </button>
        </div>
        {unsupported ? (
          <p className="pc-hs-text">
            This browser can't add PixeoCommerce to your home screen. Open this page in Safari on iPhone or Chrome on Android, then try again.
          </p>
        ) : (
          <>
            <ol className="pc-hs-steps">
              {steps.map((step, index) => (
                <li key={step.key}>
                  <span className="pc-hs-step-num" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="pc-hs-step-text">{step.text}</span>
                </li>
              ))}
            </ol>
            {note ? <p className="pc-hs-note">{note}</p> : null}
          </>
        )}
        <button type="button" className="pc-hs-btn" onClick={onClose}>
          Got it
        </button>
      </div>
    </dialog>
  );
}
