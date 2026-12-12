/**
 * The rules for one search box, without React so they can be tested: a short typing delay, and an
 * older, slower answer can never replace a newer one. Every change of text (or a retry) starts a
 * new "generation"; an answer, including a "show more" answer, is only used while its generation
 * is still the current one.
 */

export type SearchStatus = "idle" | "loading" | "ready" | "error";

export interface SearchState {
  status: SearchStatus;
  items: any[];
  total: number;
  /** True while the next page of matches is being loaded. */
  loadingMore: boolean;
  /** True when the "show more" request failed (the matches already shown stay on screen). */
  moreFailed: boolean;
}

export interface SearchPageResult {
  products: any[];
  total: number;
}

export interface SearchSessionOptions {
  fetchPage: (words: string, offset: number, limit: number, signal: AbortSignal) => Promise<SearchPageResult>;
  onChange: (state: SearchState) => void;
  firstPage: number;
  nextPage: number;
  debounceMs: number;
}

export const IDLE_SEARCH: SearchState = { status: "idle", items: [], total: 0, loadingMore: false, moreFailed: false };

export function createSearchSession(opts: SearchSessionOptions) {
  let state: SearchState = IDLE_SEARCH;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;
  let words = "";
  let enabled = false;
  let disposed = false;

  const set = (patch: Partial<SearchState>) => {
    if (disposed) return;
    state = { ...state, ...patch };
    opts.onChange(state);
  };

  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    controller?.abort();
    controller = null;
  };

  const start = () => {
    cancel();
    const id = ++generation;
    if (!enabled || !words) {
      set({ ...IDLE_SEARCH });
      return;
    }
    // earlier matches stay on screen (the screen dims them) until the new answer arrives
    set({ status: "loading", loadingMore: false, moreFailed: false });
    const ctl = new AbortController();
    controller = ctl;
    timer = setTimeout(() => {
      opts
        .fetchPage(words, 0, opts.firstPage, ctl.signal)
        .then((page) => {
          if (id !== generation) return;
          set({ status: "ready", items: page.products, total: page.total });
        })
        .catch(() => {
          if (id !== generation || ctl.signal.aborted) return;
          set({ status: "error", items: [], total: 0 });
        });
    }, opts.debounceMs);
  };

  return {
    /** Tell the session what to search for. Calling it with the same words again does nothing. */
    setQuery(nextWords: string, nextEnabled: boolean) {
      if (nextWords === words && nextEnabled === enabled) return;
      words = nextWords;
      enabled = nextEnabled;
      start();
    },
    retry() {
      start();
    },
    loadMore() {
      if (state.status !== "ready" || state.loadingMore || state.items.length >= state.total) return;
      const id = generation;
      const ctl = new AbortController();
      controller = ctl;
      set({ loadingMore: true, moreFailed: false });
      opts
        .fetchPage(words, state.items.length, opts.nextPage, ctl.signal)
        .then((page) => {
          if (id !== generation) return;
          const seen = new Set(state.items.map((p) => p.id));
          set({ items: [...state.items, ...page.products.filter((p) => !seen.has(p.id))], total: page.total, loadingMore: false });
        })
        .catch(() => {
          if (id !== generation || ctl.signal.aborted) return;
          set({ loadingMore: false, moreFailed: true });
        });
    },
    dispose() {
      disposed = true;
      generation++;
      cancel();
    },
  };
}
