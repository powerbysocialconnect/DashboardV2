"use client";

import React, { useEffect, useRef, useState } from "react";
import type { ThemeDefinition } from "@/lib/themes/types";
import {
  EDITOR_MESSAGE_TYPES,
  buildEditorInlineEditMessage,
  buildEditorSelectMessage,
  extractEditorTarget,
  formatEditorPartLabel,
  isEditorPreviewContext,
  planPartScrollDelta,
} from "@/lib/themes/editorPreviewBridge";

interface OverlayBox {
  top: number;
  left: number;
  width: number;
  height: number;
  label: string;
}

/**
 * Bottom edge of any sticky or fixed header that covers the top of the viewport.
 * Full-screen overlays (too tall to be a header) are ignored.
 */
function measureStickyTop(): number {
  let bottom = 0;
  const maxHeader = window.innerHeight / 2;
  document.body.querySelectorAll<HTMLElement>("*").forEach((node) => {
    const pos = window.getComputedStyle(node).position;
    if (pos !== "sticky" && pos !== "fixed") return;
    const rect = node.getBoundingClientRect();
    if (rect.top > 1 || rect.bottom <= 0 || rect.height > maxHeader) return;
    bottom = Math.max(bottom, rect.bottom);
  });
  return bottom;
}

function measureSectionBox(
  sectionEl: Element | null,
  themeDef?: ThemeDefinition | null
): OverlayBox | null {
  if (!sectionEl) return null;
  let rect = sectionEl.getBoundingClientRect();
  // Wrappers use display:contents so sticky headers and flex/grid layouts are never disrupted.
  // Measure the first rendered child element when the wrapper itself has a zero box.
  if (rect.width <= 0 && rect.height <= 0 && sectionEl.firstElementChild) {
    rect = sectionEl.firstElementChild.getBoundingClientRect();
  }
  if (rect.width <= 0 || rect.height <= 0) return null;
  const sectionId = sectionEl.getAttribute("data-editor-section") || "";
  if (!sectionId) return null;
  const label = formatEditorPartLabel(
    sectionId,
    themeDef,
    sectionEl.getAttribute("data-editor-label")
  );
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
    label,
  };
}

/**
 * Storefront-side bridge for the Theme Editor preview iframe.
 * Activates ONLY inside a same-origin editor iframe; never runs on a live store.
 * - Hovering a marked section shows a thin outline + part name pill
 * - Clicking a marked section posts `pixeo:editor:select`
 * - Double-clicking a marked text field enables inline contentEditable and posts
 *   `pixeo:editor:inline-edit` on blur
 * - Listens for `pixeo:editor:highlight` from the parent editor
 */
export function EditorPreviewBridge({
  isPreview,
  themeDef,
}: {
  isPreview: boolean;
  themeDef?: ThemeDefinition | null;
}) {
  const [active, setActive] = useState(false);
  const [hoverBox, setHoverBox] = useState<OverlayBox | null>(null);
  const [selectedBox, setSelectedBox] = useState<OverlayBox | null>(null);

  const selectedSectionIdRef = useRef<string | null>(null);
  const hoveredSectionElRef = useRef<Element | null>(null);
  const editingElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setActive(isEditorPreviewContext(isPreview));
  }, [isPreview]);

  useEffect(() => {
    if (!active) return;

    const origin = window.location.origin;

    const refreshSelectedBox = () => {
      const id = selectedSectionIdRef.current;
      if (!id) {
        setSelectedBox(null);
        return;
      }
      const el = document.querySelector(`[data-editor-section="${CSS.escape(id)}"]`);
      setSelectedBox(measureSectionBox(el, themeDef));
    };

    const refreshHoverBox = () => {
      if (!hoveredSectionElRef.current) {
        setHoverBox(null);
        return;
      }
      setHoverBox(measureSectionBox(hoveredSectionElRef.current, themeDef));
    };

    const onPointerMove = (e: PointerEvent) => {
      const target = e.target as Element | null;
      const sectionEl = target?.closest("[data-editor-section]") ?? null;
      if (sectionEl === hoveredSectionElRef.current) return;
      hoveredSectionElRef.current = sectionEl;
      refreshHoverBox();
    };

    const onPointerLeave = () => {
      hoveredSectionElRef.current = null;
      setHoverBox(null);
    };

    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;

      // Allow normal cursor placement while actively editing a text field
      if (editingElRef.current && editingElRef.current.contains(target)) {
        return;
      }

      const info = extractEditorTarget(target);
      if (!info) return;

      // Prevent links/buttons from navigating the preview iframe away on click
      const interactive = target.closest("a, button, [role='button']");
      if (interactive) {
        e.preventDefault();
      }

      selectedSectionIdRef.current = info.sectionId;
      refreshSelectedBox();

      window.parent.postMessage(buildEditorSelectMessage(info), origin);
    };

    const onDblClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const fieldEl = target?.closest("[data-editor-field]") as HTMLElement | null;
      if (!fieldEl) return;

      const info = extractEditorTarget(fieldEl);
      if (!info || !info.fieldKey) return;

      e.preventDefault();
      e.stopPropagation();

      window.parent.postMessage(
        {
          type: "pixeo:editor:editing",
          payload: { sectionId: info.sectionId, fieldKey: info.fieldKey },
        },
        origin
      );

      if (editingElRef.current && editingElRef.current !== fieldEl) {
        editingElRef.current.blur();
      }

      const originalText = fieldEl.textContent ?? "";
      editingElRef.current = fieldEl;

      try {
        fieldEl.contentEditable = "plaintext-only";
      } catch {
        fieldEl.contentEditable = "true";
      }
      fieldEl.setAttribute("data-editor-editing", "true");
      const prevOutline = fieldEl.style.outline;
      const prevOutlineOffset = fieldEl.style.outlineOffset;
      const prevCursor = fieldEl.style.cursor;
      fieldEl.style.outline = "2px solid var(--pc-accent, currentColor)";
      fieldEl.style.outlineOffset = "2px";
      fieldEl.style.cursor = "text";
      fieldEl.focus();

      let cancelled = false;

      const cleanup = () => {
        fieldEl.contentEditable = "inherit";
        fieldEl.removeAttribute("contenteditable");
        fieldEl.removeAttribute("data-editor-editing");
        fieldEl.style.outline = prevOutline;
        fieldEl.style.outlineOffset = prevOutlineOffset;
        fieldEl.style.cursor = prevCursor;
        fieldEl.removeEventListener("blur", onBlur);
        fieldEl.removeEventListener("keydown", onKeyDown);
        if (editingElRef.current === fieldEl) {
          editingElRef.current = null;
        }
      };

      const onKeyDown = (ke: KeyboardEvent) => {
        if (ke.key === "Escape") {
          ke.preventDefault();
          cancelled = true;
          fieldEl.textContent = originalText;
          fieldEl.blur();
        } else if (ke.key === "Enter" && !ke.shiftKey) {
          ke.preventDefault();
          fieldEl.blur();
        }
      };

      const onBlur = () => {
        const nextText = (fieldEl.textContent ?? "").replace(/\r\n/g, "\n").trim();
        cleanup();
        if (cancelled) return;
        if (nextText !== originalText.trim()) {
          const msg = buildEditorInlineEditMessage(info, nextText);
          if (msg) {
            window.parent.postMessage(msg, origin);
          }
        }
      };

      fieldEl.addEventListener("keydown", onKeyDown);
      fieldEl.addEventListener("blur", onBlur);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin) return;
      if (event.source !== window.parent) return;
      const data = event.data as {
        type?: unknown;
        payload?: { sectionId?: unknown; blockId?: unknown };
      } | null;
      if (!data || data.type !== EDITOR_MESSAGE_TYPES.HIGHLIGHT) return;

      const sectionId =
        typeof data.payload?.sectionId === "string" && data.payload.sectionId.length > 0
          ? data.payload.sectionId
          : null;
      selectedSectionIdRef.current = sectionId;
      refreshSelectedBox();

      if (sectionId) {
        const el = document.querySelector(`[data-editor-section="${CSS.escape(sectionId)}"]`);
        if (el) {
          const rect = el.getBoundingClientRect();
          const delta = planPartScrollDelta(
            { top: rect.top, bottom: rect.bottom },
            window.innerHeight,
            measureStickyTop()
          );
          if (delta !== 0) {
            window.scrollBy({ top: delta, behavior: "smooth" });
          }
        }
      }
    };

    const onScrollOrResize = () => {
      refreshSelectedBox();
      refreshHoverBox();
    };

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave, { passive: true });
    document.addEventListener("click", onClick, true);
    document.addEventListener("dblclick", onDblClick, true);
    window.addEventListener("message", onMessage);
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });

    return () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("dblclick", onDblClick, true);
      window.removeEventListener("message", onMessage);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [active, themeDef]);

  if (!active) return null;

  return (
    <div
      data-editor-overlay-root="true"
      aria-hidden="true"
      style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 9999 }}
    >
      {hoverBox && (
        <div
          className="fixed box-border pointer-events-none border-[1.5px] border-[var(--pc-accent)]"
          style={{
            top: hoverBox.top,
            left: hoverBox.left,
            width: hoverBox.width,
            height: hoverBox.height,
          }}
        >
          <span className="absolute top-0 left-0 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[11px] font-semibold leading-[18px] px-1.5 rounded-br whitespace-nowrap font-sans">
            {hoverBox.label}
          </span>
        </div>
      )}
      {selectedBox && (
        <div
          className="fixed box-border pointer-events-none border-2 border-[var(--pc-accent)]"
          style={{
            top: selectedBox.top,
            left: selectedBox.left,
            width: selectedBox.width,
            height: selectedBox.height,
          }}
        />
      )}
    </div>
  );
}
