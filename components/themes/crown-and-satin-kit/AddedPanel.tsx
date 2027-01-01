"use client";

/** The small "added to your cart" box that drops from the header. */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { Check, CloseIcon } from "./icons";
import { ADDED_EVENT, type CartLine } from "./shared";

export default function AddedPanel() {
  const w = useKitSection("crown_added");
  const { items } = useCart();
  const { openCart } = useUI();
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = usePathname();
  const [line, setLine] = useState<CartLine | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const close = () => {
    setLine(null);
    opener.current?.focus?.({ preventScroll: true });
  };

  useEffect(() => {
    const show = (event: Event) => {
      opener.current = document.activeElement as HTMLElement | null;
      setLine((event as CustomEvent<CartLine>).detail);
    };
    window.addEventListener(ADDED_EVENT, show);
    return () => window.removeEventListener(ADDED_EVENT, show);
  }, []);
  useEffect(() => setLine(null), [pathname]);
  useEffect(() => {
    if (!line) return;
    panel.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    const onDown = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) setLine(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [line]);

  // Sits right under the header, which stays on screen while this box is open.
  useLayoutEffect(() => {
    if (!line) return;
    const place = () => {
      const header = document.querySelector(".cs-header");
      panel.current?.style.setProperty("--cs-under", `${Math.max(0, header?.getBoundingClientRect().bottom ?? 0)}px`);
    };
    place();
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [line]);

  if (!line) return null;
  const count = items.reduce((n, item) => n + (item.quantity || 0), 0);
  return (
    <div className="cs-added" role="dialog" aria-label={str(w.title)} ref={panel} tabIndex={-1} data-editor-section={isPreview ? "crown_added" : undefined}>
      <p className="cs-added-head">
        <Check />
        <span {...editable(isPreview, "title")}>{str(w.title)}</span>
      </p>
      <button type="button" className="cs-icon cs-added-close" aria-label={str(w.closeLabel)} onClick={close}>
        <CloseIcon stroke={1} />
      </button>
      <div className="cs-added-item">
        {line.image ? <img src={line.image} alt="" /> : null}
        <span>
          {line.name}
          {line.variant_name ? <em>{line.variant_name}</em> : null}
        </span>
      </div>
      <div className="cs-added-actions">
        <Link className="cs-btn cs-btn-outline" href={getStoreLink("/cart")} onClick={() => setLine(null)}>
          {str(w.viewCartLabel).split("{count}").join(String(count))}
        </Link>
        <button type="button" className="cs-btn" onClick={() => { setLine(null); openCart(); }}>
          {str(w.checkoutLabel)}
        </button>
        <button type="button" className="cs-link" onClick={close}>
          {str(w.continueLabel)}
        </button>
      </div>
    </div>
  );
}
