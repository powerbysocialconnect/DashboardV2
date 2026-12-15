import type { ThemeDefinition } from "./types";

export const EDITOR_MESSAGE_TYPES = {
  SELECT: "pixeo:editor:select",
  INLINE_EDIT: "pixeo:editor:inline-edit",
  HIGHLIGHT: "pixeo:editor:highlight",
  /** Editor to preview: the owner's unsaved changes, sent on every edit. */
  DRAFT: "pixeo:editor:draft",
  /** Preview to editor: the preview has started and needs the draft and the open part. */
  READY: "pixeo:editor:ready",
} as const;

export interface EditorTarget {
  sectionId: string;
  label?: string | null;
  fieldKey?: string | null;
  repeaterKey?: string | null;
  blockIndex?: number | null;
  blockId?: string | null;
}

export interface EditorSelectMessage {
  type: typeof EDITOR_MESSAGE_TYPES.SELECT;
  payload: {
    sectionId: string;
    blockId?: string | null;
    repeaterKey?: string | null;
    blockIndex?: number | null;
    fieldKey?: string | null;
  };
}

export interface EditorInlineEditMessage {
  type: typeof EDITOR_MESSAGE_TYPES.INLINE_EDIT;
  payload: {
    sectionId: string;
    fieldKey: string;
    value: string;
    blockId?: string;
    repeaterKey?: string;
    blockIndex?: number;
  };
}

/**
 * Returns true ONLY when the storefront is rendered inside a same-origin editor preview
 * iframe. Never returns true on a live store or a standalone top-level browser tab.
 */
export function isEditorPreviewContext(
  isPreview: boolean,
  win?: {
    self?: unknown;
    top?: unknown;
    parent?: { location?: { origin?: string } };
    location?: { origin?: string; search?: string };
  } | null
): boolean {
  const w = win ?? (typeof window !== "undefined" ? window : null);
  if (!w) return false;
  if (w.self === w.top) return false;

  // Require the parent frame to be strictly same-origin; cross-origin iframes throw
  // on parent.location.origin and must never activate editor controls.
  try {
    const ownOrigin = w.location?.origin;
    const parentOrigin = w.parent?.location?.origin;
    if (!ownOrigin || !parentOrigin || parentOrigin !== ownOrigin) return false;
  } catch {
    return false;
  }

  if (isPreview) return true;
  const search = w.location?.search || "";
  if (!search) return false;
  const params = new URLSearchParams(search);
  return params.get("editor") === "1" || params.get("previewDraft") === "1";
}

/**
 * Resolves a plain-English label for a section ID using the theme definition first,
 * falling back to an explicit DOM label or a title-cased section ID.
 */
export function formatEditorPartLabel(
  sectionId: string,
  themeDef?: Pick<ThemeDefinition, "editableSections"> | null,
  explicitLabel?: string | null
): string {
  const fromDef = themeDef?.editableSections?.find((s) => s.id === sectionId)?.label;
  if (fromDef && fromDef.trim()) return fromDef.trim();
  if (explicitLabel && explicitLabel.trim()) return explicitLabel.trim();
  return sectionId
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function buildEditorSelectMessage(target: EditorTarget): EditorSelectMessage {
  const payload: EditorSelectMessage["payload"] = {
    sectionId: target.sectionId,
  };
  if (target.blockId !== undefined && target.blockId !== null) {
    payload.blockId = target.blockId;
  }
  if (target.repeaterKey) {
    payload.repeaterKey = target.repeaterKey;
  }
  if (typeof target.blockIndex === "number" && Number.isInteger(target.blockIndex)) {
    payload.blockIndex = target.blockIndex;
  }
  if (target.fieldKey) {
    payload.fieldKey = target.fieldKey;
  }
  return { type: EDITOR_MESSAGE_TYPES.SELECT, payload };
}

export function buildEditorInlineEditMessage(
  target: EditorTarget,
  value: string
): EditorInlineEditMessage | null {
  if (!target.sectionId || !target.fieldKey) return null;
  const payload: EditorInlineEditMessage["payload"] = {
    sectionId: target.sectionId,
    fieldKey: target.fieldKey,
    value,
  };
  if (
    target.repeaterKey &&
    typeof target.blockIndex === "number" &&
    Number.isInteger(target.blockIndex) &&
    target.blockIndex >= 0
  ) {
    payload.repeaterKey = target.repeaterKey;
    payload.blockIndex = target.blockIndex;
    payload.blockId = target.blockId ?? String(target.blockIndex);
  }
  return { type: EDITOR_MESSAGE_TYPES.INLINE_EDIT, payload };
}

/**
 * Extracts editor section/block/field metadata from a DOM element inside the preview.
 */
export function extractEditorTarget(el: Element | null): EditorTarget | null {
  if (!el) return null;
  const sectionEl = el.closest("[data-editor-section]");
  if (!sectionEl) return null;

  const sectionId = sectionEl.getAttribute("data-editor-section")?.trim();
  if (!sectionId) return null;

  const label = sectionEl.getAttribute("data-editor-label");
  const fieldEl = el.closest("[data-editor-field]");
  const fieldKey =
    fieldEl && sectionEl.contains(fieldEl)
      ? fieldEl.getAttribute("data-editor-field")?.trim() || null
      : null;

  const blockEl = el.closest("[data-editor-block]");
  let blockIndex: number | null = null;
  let blockId: string | null = null;
  let repeaterKey: string | null = null;

  if (blockEl && sectionEl.contains(blockEl)) {
    const rawIdx = blockEl.getAttribute("data-editor-block")?.trim() || "";
    const parsedIdx = Number.parseInt(rawIdx, 10);
    if (Number.isInteger(parsedIdx) && parsedIdx >= 0) {
      blockIndex = parsedIdx;
      blockId = rawIdx;
    }
    const repEl = blockEl.closest("[data-editor-repeater]");
    if (repEl && sectionEl.contains(repEl)) {
      repeaterKey = repEl.getAttribute("data-editor-repeater")?.trim() || null;
    }
  }

  return { sectionId, label, fieldKey, repeaterKey, blockIndex, blockId };
}

/**
 * How far to scroll (in px, positive = down) so a picked part is shown in the preview.
 * - A part that fits in the visible area is centred.
 * - A part taller than the visible area lines up its top, unless its top is already visible.
 * - A part already fully visible is not moved.
 * `stickyTop` is the bottom edge of any sticky or fixed header that covers the top of the preview.
 * Returns 0 when no scroll is needed.
 */
export function planPartScrollDelta(
  part: { top: number; bottom: number },
  viewportHeight: number,
  stickyTop = 0
): number {
  const bandTop = Math.max(0, stickyTop);
  const bandHeight = viewportHeight - bandTop;
  if (bandHeight <= 0) return 0;
  const partHeight = part.bottom - part.top;

  const fullyVisible = part.top >= bandTop && part.bottom <= viewportHeight;
  if (fullyVisible) return 0;

  if (partHeight > bandHeight) {
    const topVisible = part.top >= bandTop && part.top < viewportHeight;
    if (topVisible) return 0;
    return Math.round(part.top - bandTop);
  }

  const partCenter = part.top + partHeight / 2;
  const bandCenter = bandTop + bandHeight / 2;
  return Math.round(partCenter - bandCenter);
}

/**
 * Whether the theme editor preview can load yet.
 * The preview must never load without a real store address, because the storefront
 * falls back to demo products when it has no store. So: loading until the store is
 * known, an error (with retry) when it cannot be loaded, and ready only with an address.
 */
export function previewSourceState(input: {
  loading: boolean;
  loadFailed: boolean;
  subdomain: string;
}): "loading" | "error" | "ready" {
  if (input.loadFailed) return "error";
  if (input.loading) return "loading";
  if (!input.subdomain.trim()) return "error";
  return "ready";
}
