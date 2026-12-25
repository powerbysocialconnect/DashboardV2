"use client";

import React, { useLayoutEffect, useRef } from "react";
import { SectionColourScope } from "./SectionColourScope";

const NON_VISUAL_TAGS = new Set(["STYLE", "LINK", "SCRIPT"]);

/** A header component may draw the announcement bar above itself. That bar is its own section, never the header. */
function isOtherSection(el: Element, sectionId: string): boolean {
  if (sectionId !== "header") return false;
  const own = el.getAttribute("data-pc-section-marker") ?? el.getAttribute("data-editor-section");
  return own !== null && own !== sectionId;
}

function findFirstVisualChild(container: Element, sectionId: string): Element | null {
  for (let el = container.firstElementChild; el; el = el.nextElementSibling) {
    if (NON_VISUAL_TAGS.has(el.tagName.toUpperCase()) || isOtherSection(el, sectionId)) continue;
    if (el.hasAttribute("data-pc-section-colours")) {
      const inner = findFirstVisualChild(el, sectionId);
      if (inner) return inner;
      continue;
    }
    return el;
  }
  return null;
}

/**
 * Stamps `data-editor-section` (and optional `data-editor-label`) directly onto
 * the first rendered visual element child ONLY when `isPreview` is true.
 *
 * - Live stores (`!isPreview`): renders children unchanged with zero wrappers or attributes.
 * - Preview iframe (`isPreview`): uses a `display: contents` container so sticky headers
 *   and flex/grid parents are unaffected, while giving the real `<header>`/`<section>`/`<footer>`
 *   the `data-editor-section` attribute so it has a real bounding box for hover, click, and scrollIntoView.
 */
export function EditorSectionMarker({
  sectionId,
  label,
  isPreview,
  section,
  children,
}: {
  sectionId: string;
  label?: string;
  isPreview?: boolean;
  section?: Record<string, unknown> | null;
  children: React.ReactNode;
}) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!isPreview || !sectionId) return;
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    let stampedEl: Element | null = null;

    const apply = () => {
      const next = findFirstVisualChild(wrapper, sectionId);
      if (stampedEl && stampedEl !== next) {
        if (stampedEl.getAttribute("data-editor-section") === sectionId) {
          stampedEl.removeAttribute("data-editor-section");
          stampedEl.removeAttribute("data-editor-label");
        }
      }
      stampedEl = next;
      if (!stampedEl) return;
      stampedEl.setAttribute("data-editor-section", sectionId);
      if (label) {
        stampedEl.setAttribute("data-editor-label", label);
      } else {
        stampedEl.removeAttribute("data-editor-label");
      }
    };

    apply();

    const observer = new MutationObserver(apply);
    observer.observe(wrapper, { childList: true });

    return () => {
      observer.disconnect();
      if (stampedEl && stampedEl.getAttribute("data-editor-section") === sectionId) {
        stampedEl.removeAttribute("data-editor-section");
        stampedEl.removeAttribute("data-editor-label");
      }
    };
  }, [isPreview, sectionId, label]);

  const scopedChildren = (
    <SectionColourScope section={section} sectionId={sectionId}>
      {children}
    </SectionColourScope>
  );

  if (!isPreview || !sectionId) {
    return scopedChildren;
  }

  return (
    <div ref={wrapperRef} data-pc-section-marker={sectionId} style={{ display: "contents" }}>
      {scopedChildren}
    </div>
  );
}
