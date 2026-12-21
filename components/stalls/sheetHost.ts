"use client";

import { createContext, useContext } from "react";

/**
 * The dialog element a stall sheet is shown in. Menus and pickers open inside it: a native modal
 * dialog sits above everything else on the page, so anything rendered elsewhere would be hidden.
 */
export const SheetHostContext = createContext<HTMLElement | null>(null);

export function useSheetHost(): HTMLElement | undefined {
  return useContext(SheetHostContext) ?? undefined;
}
