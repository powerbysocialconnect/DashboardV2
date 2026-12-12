/**
 * What a search panel shows for the current box, without React so it can be tested. Used by the
 * theme-owned search panels (Northform, Velune); the rules match the platform overlay.
 */
import { searchWords } from "./searchText";
import type { SearchStatus } from "./searchSession";

export type SearchViewKind = "idle" | "loading" | "error" | "empty" | "results";

export interface SearchView {
  kind: SearchViewKind;
  /** A new search is on its way: the earlier matches stay but are dimmed. */
  refreshing: boolean;
  /** The count line is only shown for a finished search. */
  showCount: boolean;
  /** More matches exist on the server than are shown. */
  canLoadMore: boolean;
}

export interface SearchViewInput {
  /** True on a real store (the server searches); false in the editor preview and demo. */
  live: boolean;
  query: string;
  status: SearchStatus;
  shown: number;
  total: number;
}

export function deriveSearchView({ live, query, status, shown, total }: SearchViewInput): SearchView {
  const base = { refreshing: false, showCount: false, canLoadMore: false };
  if (searchWords(query).length === 0) return { kind: "idle", ...base };
  if (live) {
    if (status === "error") return { kind: "error", ...base };
    if (shown === 0 && status !== "ready") return { kind: "loading", ...base };
    if (shown === 0) return { kind: "empty", ...base };
    return {
      kind: "results",
      refreshing: status === "loading",
      showCount: status === "ready" && total > 0,
      canLoadMore: shown < total,
    };
  }
  if (shown === 0) return { kind: "empty", ...base };
  return { kind: "results", refreshing: false, showCount: true, canLoadMore: false };
}

/** Index of the element that should get focus when Tab is pressed inside the panel (wraps around). */
export function nextFocusIndex(count: number, current: number, backwards: boolean): number {
  if (count <= 0) return -1;
  if (current < 0 || current >= count) return backwards ? count - 1 : 0;
  if (backwards) return current === 0 ? count - 1 : current - 1;
  return current === count - 1 ? 0 : current + 1;
}

export const fillCount = (template: string, count: number): string => template.replace("{count}", String(count));
