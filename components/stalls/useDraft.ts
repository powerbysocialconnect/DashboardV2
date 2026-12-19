"use client";

import { useCallback, useEffect, useState } from "react";
import { parseDraft, serialiseDraft } from "@/lib/stalls/draft";

/**
 * Form state that survives a reload or a phone closing the browser in the background.
 * Kept on this device only, and dropped when the saved version has changed since.
 * Use it only in components that render after data has loaded in the browser.
 */
export function useDraft<T extends object>(key: string, saved: T) {
  const storageKey = `pc-stall-draft:${key}`;
  const [base, setBase] = useState(saved);
  const [restored, setRestored] = useState(false);
  const [value, setValue] = useState<T>(() => {
    try {
      return parseDraft(window.localStorage.getItem(storageKey), saved) ?? saved;
    } catch {
      return saved;
    }
  });
  const dirty = JSON.stringify(value) !== JSON.stringify(base);

  // Runs once: tells the seller when the form opened with an unfinished draft.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reports what the first render read from storage
    setRestored(dirty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      if (dirty) window.localStorage.setItem(storageKey, serialiseDraft(value, base));
      else window.localStorage.removeItem(storageKey);
    } catch {
      // Storage is full or blocked: the form still works, only without the safety copy.
    }
  }, [storageKey, value, base, dirty]);

  const update = useCallback((patch: Partial<T>) => setValue((prev) => ({ ...prev, ...patch })), []);

  /** Call after a successful save: what is on screen is now the saved version. */
  const markSaved = useCallback(
    (next: T) => {
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // See above.
      }
      setBase(next);
      setValue(next);
      setRestored(false);
    },
    [storageKey]
  );

  const discard = useCallback(() => {
    setValue(base);
    setRestored(false);
  }, [base]);

  return { value, setValue, update, dirty, restored, discard, markSaved };
}
