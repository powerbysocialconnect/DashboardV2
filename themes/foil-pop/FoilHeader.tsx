"use client";

import React, { useEffect, useRef, useState } from "react";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { FoilAvatar, FoilIcon, useShareLink } from "./FoilParts";

export interface FoilHeaderText {
  logo: string;
  items: string;
  allItems: string;
  categories: string[];
  /** The stall's full address, shared from the header on the home page. */
  address: string;
  sampleBadge: boolean;
}

export function FoilHeader({
  text,
  page,
  active = "",
  onPick,
}: {
  text: FoilHeaderText;
  page: "home" | "item";
  active?: string;
  /** On the home page a choice filters in place; elsewhere the link takes the buyer home. */
  onPick?: (category: string) => void;
}) {
  const { name, homeHref, cart, isPreview } = useStall();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const { notice, share } = useShareLink();
  const count = cart.items.reduce((sum, i) => sum + i.quantity, 0);

  const toggle = (button: HTMLElement) => {
    trigger.current = button;
    setOpen((v) => !v);
  };

  useEffect(() => {
    if (!open) return;
    const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    items()[0]?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
        return;
      }
      if (e.key === "Tab") return setOpen(false);
      const list = items();
      const at = list.indexOf(document.activeElement as HTMLElement);
      const next =
        e.key === "ArrowDown" ? at + 1 : e.key === "ArrowUp" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : null;
      if (next === null) return;
      e.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    };
    const onDown = (e: MouseEvent) => {
      const at = e.target as Node;
      if (!menu.current?.contains(at) && !trigger.current?.contains(at)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const hrefFor = (category: string) => {
    const [path, query = ""] = homeHref.split("?");
    const params = new URLSearchParams(query);
    if (category) params.set("cat", category);
    const q = params.toString();
    return `${path}${q ? `?${q}` : ""}#fp-items`;
  };

  return (
    <header className={`fp-header is-${page}`} data-pc-section="header" data-editor-section={isPreview ? "header" : undefined}>
      <div className="fp-header-inner">
        {page === "item" ? (
          <a className="fp-round fp-back" href={homeHref} aria-label={`Back to ${name}`}>
            <FoilIcon name="back" />
          </a>
        ) : null}
        <a className="fp-brand" href={homeHref}>
          <FoilAvatar src={text.logo} name={name} />
          <span>{name}</span>
        </a>
        {text.sampleBadge ? <span className="fp-badge">Sample stall</span> : null}
        <button type="button" className="fp-pill fp-items-trigger" aria-haspopup="menu" aria-expanded={open} onClick={(e) => toggle(e.currentTarget)}>
          <FoilIcon name={open ? "chevronUp" : "chevronDown"} />
          <span>{text.items}</span>
        </button>
        <div className="fp-header-end">
          {page === "home" ? (
            <>
              <button type="button" className="fp-pill fp-header-share" onClick={() => share(name, text.address)}>
                <FoilIcon name="share" />
                <span>Share</span>
              </button>
              <button type="button" className="fp-round fp-menu-trigger" aria-label="Items menu" aria-haspopup="menu" aria-expanded={open} onClick={(e) => toggle(e.currentTarget)}>
                <FoilIcon name={open ? "close" : "menu"} />
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="fp-round fp-cart-trigger"
            onClick={() => cart.setOpen(true)}
            aria-label={count ? `Open cart, ${count} ${count === 1 ? "item" : "items"}` : "Open cart"}
          >
            <FoilIcon name="bag" />
            {count ? <b>{count}</b> : null}
          </button>
        </div>
      </div>
      {open ? (
        <div className="fp-menu" ref={menu} role="menu" aria-label={text.items}>
          <p aria-hidden="true">
            {text.items}
            <FoilIcon name="chevronUp" />
          </p>
          {["", ...text.categories].map((category) => (
            <a
              key={category || "all"}
              role="menuitem"
              href={hrefFor(category)}
              aria-current={category === active ? "true" : undefined}
              onClick={(e) => {
                setOpen(false);
                trigger.current?.focus({ preventScroll: true });
                if (!onPick) return;
                e.preventDefault();
                onPick(category);
                document.getElementById("fp-items")?.scrollIntoView({ block: "start" });
              }}
            >
              {category || text.allItems}
            </a>
          ))}
        </div>
      ) : null}
      {notice ? (
        <p className="fp-notice fp-header-notice" role="status">
          {notice}
        </p>
      ) : null}
    </header>
  );
}

export function FoilFooter() {
  const { hideBranding, isPreview, sectionStyle } = useStall();
  if (hideBranding) return null;
  return (
    <footer className="fp-footer" data-pc-section="footer" data-editor-section={isPreview ? "footer" : undefined} style={sectionStyle("footer")}>
      <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
        Made with <strong>PixeoCommerce</strong>
      </a>
    </footer>
  );
}
