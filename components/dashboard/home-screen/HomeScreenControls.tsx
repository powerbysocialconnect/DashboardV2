"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, SquarePlus, X } from "lucide-react";
import { backTarget, isOwnerHomePath } from "@/lib/dashboard/homeScreen";
import { useHomeScreen } from "./HomeScreenProvider";
import type { HomeScreenVariant } from "./HomeScreenSheet";

/** Menu entry, phones only. Hidden once opened from the home screen. */
export function HomeScreenEntry({ variant, onBeforeOpen }: { variant: HomeScreenVariant; onBeforeOpen?: () => void }) {
  const { mode, addToHomeScreen } = useHomeScreen();
  if (mode === "hidden") return null;
  return (
    <button
      type="button"
      className="pc-hs-entry"
      data-variant={variant}
      onClick={() => {
        onBeforeOpen?.();
        addToHomeScreen(variant);
      }}
    >
      <SquarePlus size={20} strokeWidth={1.6} aria-hidden="true" />
      <span>Add to Home Screen</span>
    </button>
  );
}

/** Small closable card on the dashboard home, phones only. It is part of the page, never a popup. */
export function HomeScreenCard({ variant, noun }: { variant: HomeScreenVariant; noun: "store" | "website" | "stall" }) {
  const pathname = usePathname();
  const { mode, cardDismissed, dismissCard, addToHomeScreen } = useHomeScreen();
  if (mode === "hidden" || cardDismissed || !isOwnerHomePath(pathname)) return null;
  return (
    <section className="pc-hs-card" data-variant={variant} aria-labelledby="pc-hs-card-title">
      <div className="pc-hs-card-copy">
        <h2 id="pc-hs-card-title">Keep your {noun} one tap away</h2>
        <p>Add PixeoCommerce to your home screen and it opens full screen, like an app.</p>
        <button type="button" className="pc-hs-btn" onClick={() => addToHomeScreen(variant)}>
          Add to Home Screen
        </button>
      </div>
      <button type="button" className="pc-hs-icon-btn pc-hs-card-close" aria-label="Close this card" onClick={dismissCard}>
        <X size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </section>
  );
}

/** Opened from the home screen there is no browser bar, so every screen except the first gets a way back. */
export function StandaloneBackBar({ variant }: { variant: HomeScreenVariant }) {
  const pathname = usePathname();
  const router = useRouter();
  const { standalone } = useHomeScreen();
  const ref = useRef<HTMLDivElement>(null);
  const shown = standalone && !isOwnerHomePath(pathname);

  // A sticky "you're editing as admin" banner sits above the Back bar: keep the Back bar and page headers under it.
  useEffect(() => {
    const bar = ref.current;
    const banner = bar?.parentElement?.querySelector<HTMLElement>(':scope > [role="status"].sticky') ?? null;
    if (!shown || !banner) return;
    const root = document.documentElement;
    const apply = () => root.style.setProperty("--pc-hs-banner", `${banner.getBoundingClientRect().height}px`);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--pc-hs-banner");
    };
  }, [shown, pathname]);

  if (!shown) return null;
  return (
    <div className="pc-hs-back" data-variant={variant} ref={ref}>
      <button
        type="button"
        onClick={() => {
          const target = backTarget(window.history.length, pathname);
          if (target === "history") router.back();
          else router.push(target);
        }}
      >
        <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
        <span>Back</span>
      </button>
    </div>
  );
}
