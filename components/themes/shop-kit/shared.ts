"use client";

import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { isSafeLinkUrl } from "@/lib/themes/linkValue";

export type KitSection = Record<string, any>;

export const str = (value: unknown, fallback = ""): string => (typeof value === "string" ? value : fallback);

export const list = (value: unknown): KitSection[] =>
  Array.isArray(value) ? value.filter((v): v is KitSection => Boolean(v) && typeof v === "object") : [];

/** "a, b, c" as typed by the owner. */
export const csv = (value: unknown): string[] =>
  str(value)
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

/** The saved (or default) settings of one section. */
export function useKitSection(type: string): KitSection {
  const { sections } = useStorefront();
  return sections.find((s: any) => s?.type === type) ?? {};
}

/** The theme's own default for a field, to tell sample text from the owner's. */
export function useKitDefault(sectionId: string, key: string): unknown {
  const { themeDef } = useStorefront();
  return themeDef?.editableSections.find((s) => s.id === sectionId)?.fields.find((f) => f.key === key)?.defaultValue;
}

/**
 * Sample facts (sizes, fit notes, specs) show in the editor and the demo, never on a
 * live website: there they only show once the website owner has changed them.
 */
export function useOwnFacts(sectionId: string, key: string, value: unknown): boolean {
  const { isPreview } = useStorefront();
  const sample = useKitDefault(sectionId, key);
  return Boolean(isPreview) || JSON.stringify(value ?? null) !== JSON.stringify(sample ?? null);
}

/** A typed link made safe; own paths get the website prefix. Empty when there is none. */
export function kitHref(value: unknown, getStoreLink: (path: string) => string): string {
  const raw = str(value).trim();
  if (!raw || !isSafeLinkUrl(raw)) return "";
  return raw.startsWith("/") ? getStoreLink(raw) : raw;
}

/** Marks a text for click-to-edit in the editor preview only. */
export const editable = (isPreview: boolean | undefined, key: string) => (isPreview ? { "data-editor-field": key } : {});
