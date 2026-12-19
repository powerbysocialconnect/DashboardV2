"use client";

import { useCallback, useReducer } from "react";

export const MAX_EDITOR_HISTORY = 50;

export interface EditorSnapshot {
  themeCode: string;
  tokens: Record<string, unknown>;
  sections: Record<string, Record<string, unknown>>;
  sectionOrder: string[];
  logoUrl: string;
}

export interface EditorHistoryState {
  past: EditorSnapshot[];
  present: EditorSnapshot;
  future: EditorSnapshot[];
  savedSignature: string;
}

export type EditorHistoryAction =
  | { type: "push"; snapshot: EditorSnapshot }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "resetSection"; sectionId: string; sectionDefaults: Record<string, unknown> }
  | { type: "markSaved"; snapshot?: EditorSnapshot }
  | { type: "replaceAll"; snapshot: EditorSnapshot };

export function serializeSnapshot(snapshot: EditorSnapshot): string {
  return JSON.stringify(snapshot);
}

function cloneSnapshot(snapshot: EditorSnapshot): EditorSnapshot {
  return JSON.parse(JSON.stringify(snapshot)) as EditorSnapshot;
}

export function createInitialEditorHistoryState(initial: EditorSnapshot): EditorHistoryState {
  const cloned = cloneSnapshot(initial);
  return {
    past: [],
    present: cloned,
    future: [],
    savedSignature: serializeSnapshot(cloned),
  };
}

export function editorHistoryReducer(
  state: EditorHistoryState,
  action: EditorHistoryAction
): EditorHistoryState {
  switch (action.type) {
    case "push": {
      const next = cloneSnapshot(action.snapshot);
      if (serializeSnapshot(next) === serializeSnapshot(state.present)) {
        return state;
      }
      const nextPast = [...state.past, state.present];
      const boundedPast =
        nextPast.length > MAX_EDITOR_HISTORY
          ? nextPast.slice(nextPast.length - MAX_EDITOR_HISTORY)
          : nextPast;
      return {
        ...state,
        past: boundedPast,
        present: next,
        future: [],
      };
    }

    case "undo": {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        ...state,
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future].slice(0, MAX_EDITOR_HISTORY),
      };
    }

    case "redo": {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return {
        ...state,
        past: [...state.past, state.present].slice(-MAX_EDITOR_HISTORY),
        present: next,
        future: rest,
      };
    }

    case "resetSection": {
      const next: EditorSnapshot = {
        ...cloneSnapshot(state.present),
        sections: {
          ...cloneSnapshot(state.present).sections,
          [action.sectionId]: JSON.parse(JSON.stringify(action.sectionDefaults)) as Record<
            string,
            unknown
          >,
        },
      };
      return editorHistoryReducer(state, { type: "push", snapshot: next });
    }

    case "markSaved": {
      const target = action.snapshot ? cloneSnapshot(action.snapshot) : state.present;
      return {
        ...state,
        present: target,
        savedSignature: serializeSnapshot(target),
      };
    }

    case "replaceAll": {
      const cloned = cloneSnapshot(action.snapshot);
      return {
        past: [],
        present: cloned,
        future: [],
        savedSignature: serializeSnapshot(cloned),
      };
    }

    default:
      return state;
  }
}

export interface UseEditorHistoryReturn {
  current: EditorSnapshot;
  canUndo: boolean;
  canRedo: boolean;
  isDirty: boolean;
  push: (next: EditorSnapshot) => void;
  undo: () => void;
  redo: () => void;
  resetSection: (sectionId: string, sectionDefaults: Record<string, unknown>) => void;
  markSaved: (savedSnapshot?: EditorSnapshot) => void;
  replaceAll: (snapshot: EditorSnapshot) => void;
}

export function useEditorHistory(initial: EditorSnapshot): UseEditorHistoryReturn {
  const [state, dispatch] = useReducer(
    editorHistoryReducer,
    initial,
    createInitialEditorHistoryState
  );

  const push = useCallback((snapshot: EditorSnapshot) => {
    dispatch({ type: "push", snapshot });
  }, []);

  const undo = useCallback(() => {
    dispatch({ type: "undo" });
  }, []);

  const redo = useCallback(() => {
    dispatch({ type: "redo" });
  }, []);

  const resetSection = useCallback(
    (sectionId: string, sectionDefaults: Record<string, unknown>) => {
      dispatch({ type: "resetSection", sectionId, sectionDefaults });
    },
    []
  );

  const markSaved = useCallback((savedSnapshot?: EditorSnapshot) => {
    dispatch({ type: "markSaved", snapshot: savedSnapshot });
  }, []);

  const replaceAll = useCallback((snapshot: EditorSnapshot) => {
    dispatch({ type: "replaceAll", snapshot });
  }, []);

  return {
    current: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    isDirty: serializeSnapshot(state.present) !== state.savedSignature,
    push,
    undo,
    redo,
    resetSection,
    markSaved,
    replaceAll,
  };
}
