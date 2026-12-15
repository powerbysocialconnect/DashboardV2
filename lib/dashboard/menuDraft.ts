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

/**
 * Take every link to one page out of a menu and change nothing else. A top-level link that had a
 * dropdown hands its dropdown links up, in place, so no other link is lost. `removed` counts the
 * links taken out (0 means the menu does not use the page).
 */
export function removePageFromDraft(items: DraftItem[], pageId: string): { items: DraftItem[]; removed: number } {
  const isLink = (i: DraftItem) => i.linkType === "page" && i.targetId === pageId;
  let removed = 0;
  const out: DraftItem[] = [];
  for (const top of items) {
    const keptKids = (top.children || []).filter((c) => {
      if (isLink(c)) {
        removed += 1;
        return false;
      }
      return true;
    });
    if (isLink(top)) {
      removed += 1;
      for (const kid of keptKids) out.push({ ...kid, children: [] });
      continue;
    }
    out.push({ ...top, children: keptKids });
  }
  return { items: out, removed };
}

/** Move one item (top-level when parent is null, else a child of `parent`) from one index to another. */
export function reorderItems(items: DraftItem[], parent: string | null, from: number, to: number): DraftItem[] {
  if (from === to) return items;
  const move = (list: DraftItem[]) => {
    if (from < 0 || from >= list.length || to < 0 || to >= list.length) return list;
    const next = [...list];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
  };
  if (parent === null) return move(items);
  return items.map((it) => (it.key === parent ? { ...it, children: move(it.children || []) } : it));
}
