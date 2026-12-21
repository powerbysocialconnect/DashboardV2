"use client";

import { useEffect } from "react";

const SHELL = '[data-pc-theme="she-like"]';

/** Puts a class on the theme's outer wrapper while a page needs it (sticky bar room, open panel). */
export function useShellClass(name: string, on = true) {
  useEffect(() => {
    if (!on) return;
    const el = document.querySelector(SHELL);
    el?.classList.add(name);
    return () => el?.classList.remove(name);
  }, [name, on]);
}
