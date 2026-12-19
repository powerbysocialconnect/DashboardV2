"use client";

import React, { useLayoutEffect, useRef } from "react";
import { useStorefrontOptional } from "./ThemeFrame";
import { sectionColourInlineStyle } from "@/lib/themes/sectionColours";

const NON_VISUAL_TAGS = new Set(["STYLE", "LINK", "SCRIPT"]);

function findFirstVisualChild(container: Element): HTMLElement | null {
  for (let el = container.firstElementChild; el; el = el.nextElementSibling) {
    if (!NON_VISUAL_TAGS.has(el.tagName.toUpperCase()) && el instanceof HTMLElement) {
      return el;
    }
  }
  return null;
}

/**
 * Applies per-section background and text CSS variables (`--section-bg`, `--section-fg`)
 * to a section's outer element when the owner has set custom colours on `section.style`.
 *
 * - When neither colour is set: renders `children` untouched with zero extra DOM nodes,
 *   so existing websites and stores look pixel-identical.
 * - When a colour is set: uses a `display: contents` container so sticky headers and
 *   flex/grid parents are unaffected, exposes `--section-bg` / `--section-fg` from SSR
 *   first paint, and stamps the attributes and variables onto the real outer element.
 */
export function SectionColourScope({
  section,
  sectionId,
  children,
}: {
  section?: Record<string, unknown> | null;
  sectionId?: string;
  children: React.ReactNode;
}) {
  const ctx = useStorefrontOptional();
  const resolvedSection =
    section ??
    (sectionId && ctx?.sections
      ? ctx.sections.find((s) => s && (s.id === sectionId || s.type === sectionId))
      : null);

  const { style, hasBg, hasFg, vars } = sectionColourInlineStyle(resolvedSection);
  const bgVal = vars["--section-bg"] ?? "";
  const fgVal = vars["--section-fg"] ?? "";
  const active = hasBg || hasFg;
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!active) return;
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    let stampedEl: HTMLElement | null = null;

    const clear = (el: HTMLElement | null) => {
      if (!el) return;
      el.removeAttribute("data-pc-section-bg");
      el.removeAttribute("data-pc-section-fg");
      el.style.removeProperty("--section-bg");
      el.style.removeProperty("--section-fg");
    };

    const apply = () => {
      const next = findFirstVisualChild(wrapper);
      if (stampedEl && stampedEl !== next) {
        clear(stampedEl);
      }
      stampedEl = next;
      if (!stampedEl) return;
      if (bgVal) {
        stampedEl.setAttribute("data-pc-section-bg", "1");
        stampedEl.style.setProperty("--section-bg", bgVal);
      } else {
        stampedEl.removeAttribute("data-pc-section-bg");
        stampedEl.style.removeProperty("--section-bg");
      }
      if (fgVal) {
        stampedEl.setAttribute("data-pc-section-fg", "1");
        stampedEl.style.setProperty("--section-fg", fgVal);
      } else {
        stampedEl.removeAttribute("data-pc-section-fg");
        stampedEl.style.removeProperty("--section-fg");
      }
    };

    apply();

    const observer = new MutationObserver(apply);
    observer.observe(wrapper, { childList: true });

    return () => {
      observer.disconnect();
      clear(stampedEl);
    };
  }, [active, bgVal, fgVal]);

  if (!active) {
    return <>{children}</>;
  }

  return (
    <div
      ref={wrapperRef}
      data-pc-section-colours=""
      data-pc-section-bg={hasBg ? "1" : undefined}
      data-pc-section-fg={hasFg ? "1" : undefined}
      style={{ display: "contents", ...style }}
    >
      {children}
    </div>
  );
}
