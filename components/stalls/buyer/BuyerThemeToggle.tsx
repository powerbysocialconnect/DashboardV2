"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { BUYER_THEME_KEY, parseBuyerTheme, type BuyerTheme } from "./buyerTheme";

function applyTheme(theme: BuyerTheme) {
  if (typeof document === "undefined") return;
  document.querySelectorAll<HTMLElement>(".pc-buy").forEach((el) => {
    el.setAttribute("data-theme", theme);
  });
  try {
    window.localStorage.setItem(BUYER_THEME_KEY, theme);
  } catch {
    // Storage may be blocked in private browsing.
  }
  try {
    document.cookie = `${BUYER_THEME_KEY}=${theme}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // Ignore cookie write failures.
  }
}

export function BuyerThemeToggle({ initialTheme = "light" }: { initialTheme?: BuyerTheme }) {
  const [theme, setTheme] = useState<BuyerTheme>(initialTheme);

  useEffect(() => {
    let saved: BuyerTheme | null = null;
    try {
      const raw = window.localStorage.getItem(BUYER_THEME_KEY);
      if (raw === "dark" || raw === "light") saved = raw;
    } catch {
      // Ignore storage access errors.
    }
    const domTheme = document.querySelector<HTMLElement>(".pc-buy")?.getAttribute("data-theme");
    const next = saved ?? parseBuyerTheme(domTheme ?? initialTheme);
    setTheme(next);
    document.querySelectorAll<HTMLElement>(".pc-buy").forEach((el) => {
      el.setAttribute("data-theme", next);
    });
  }, [initialTheme]);

  function select(next: BuyerTheme) {
    setTheme(next);
    applyTheme(next);
  }

  return (
    <div className="pc-buy-theme" role="group" aria-label="Colour theme">
      <button
        type="button"
        aria-label="Light theme"
        aria-pressed={theme === "light"}
        onClick={() => select("light")}
      >
        <Sun size={15} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Dark theme"
        aria-pressed={theme === "dark"}
        onClick={() => select("dark")}
      >
        <Moon size={15} strokeWidth={1.9} aria-hidden="true" />
      </button>
    </div>
  );
}
