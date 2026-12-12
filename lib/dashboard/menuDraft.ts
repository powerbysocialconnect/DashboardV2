import type { MenuLinkType, StoreMenuItem, StoreMenuItemInput } from "@/lib/menus/types";

/** Client-side copy of a menu item while the owner edits. `key` is only for React and drag-and-drop. */
export interface DraftItem {
  key: string;
  label: string;
  linkType: MenuLinkType;
  targetId: string | null;
  targetUrl: string | null;
  resolvedHref: string;
  openInNewTab: boolean;
  targetMissing?: boolean;
  missingReason?: string;
  children?: DraftItem[];
}

let counter = 0;
const nextKey = () => `d${Date.now().toString(36)}${(counter++).toString(36)}`;

export function newDraftItem(
  init: Pick<DraftItem, "label" | "linkType"> & Partial<Pick<DraftItem, "targetId" | "targetUrl" | "openInNewTab">>
): DraftItem {
  return {
    key: nextKey(),
    label: init.label,
    linkType: init.linkType,
    targetId: init.targetId ?? null,
    targetUrl: init.targetUrl ?? null,
    resolvedHref: "",
    openInNewTab: init.openInNewTab ?? false,
    children: [],
  };
}

export function toDraft(items: StoreMenuItem[]): DraftItem[] {
  return [...items]
    .sort((a, b) => a.position - b.position)
    .map((i) => ({
      key: i.id || nextKey(),
      label: i.label,
      linkType: i.linkType,
      targetId: i.targetId,
      targetUrl: i.targetUrl,
      resolvedHref: i.resolvedHref,
      openInNewTab: i.openInNewTab,
      targetMissing: i.targetMissing,
      missingReason: i.missingReason,
      children: toDraft(i.children || []),
    }));
}

/** Menus allow one level of dropdown; deeper nesting is flattened into the dropdown. */
export function itemsToPayload(items: DraftItem[]): StoreMenuItemInput[] {
  return items.map((i) => ({
    label: i.label.trim(),
    linkType: i.linkType,
    targetId: i.linkType === "custom" ? null : i.targetId,
    targetUrl: i.linkType === "custom" ? i.targetUrl : null,
    openInNewTab: i.openInNewTab,
    children: (i.children || []).map((c) => ({
      label: c.label.trim(),
      linkType: c.linkType,
      targetId: c.linkType === "custom" ? null : c.targetId,
      targetUrl: c.linkType === "custom" ? c.targetUrl : null,
      openInNewTab: c.openInNewTab,
    })),
  }));
}
