"use client";

import { useEffect } from "react";

export const UNSAVED_CHANGES_MESSAGE =
  "You have changes that are not saved. If you leave now, they will be lost.";

/**
 * Decides whether a click on a link would leave the current page. Same-page
 * anchors, new tabs and downloads are not "leaving".
 */
export function isLeavingLink(
  anchor: { href: string; target?: string; hasAttribute?: (name: string) => boolean },
  currentHref: string
): boolean {
  if (!anchor.href) return false;
  if (anchor.target && anchor.target !== "_self") return false;
  if (anchor.hasAttribute?.("download")) return false;
  try {
    const next = new URL(anchor.href, currentHref);
    const here = new URL(currentHref);
    if (next.protocol !== "http:" && next.protocol !== "https:") return false;
    return next.origin !== here.origin || next.pathname !== here.pathname || next.search !== here.search;
  } catch {
    return false;
  }
}

/**
 * While `dirty` is true, closing or reloading the tab and clicking a link that
 * leaves the page both ask first.
 */
export function useUnsavedChangesWarning(dirty: boolean, message: string = UNSAVED_CHANGES_MESSAGE) {
  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = e.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (!isLeavingLink(anchor, window.location.href)) return;
      if (!window.confirm(message)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, message]);
}
