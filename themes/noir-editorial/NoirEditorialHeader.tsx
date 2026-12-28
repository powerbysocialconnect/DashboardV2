"use client";

import React, { useEffect, useRef, useState } from "react";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { siteWords } from "@/lib/stalls/siteWords";

export interface NoirEditorialHeaderProps {
  categories: string[];
  activeCategory: string;
  onSelectCategory: (category: string) => void;
  onShare?: () => void;
  backHref?: string;
  homeLabel?: string;
  itemsLabel?: string;
  allLabel?: string;
}

export function NoirEditorialHeader({
  categories,
  activeCategory,
  onSelectCategory,
  onShare,
  backHref,
  homeLabel = "Stall",
  itemsLabel = "Items",
  allLabel = "All items",
}: NoirEditorialHeaderProps) {
  const { name, avatar, homeHref, cart, isPreview, sectionStyle, stall } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
  const [itemsOpen, setItemsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const mobilePanelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const menuItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mobileItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const ownHeader = sectionStyle("header");

  const navCategories = categories;

  function visibleMenuItems(): HTMLButtonElement[] {
    const isPhone = typeof window !== "undefined" && window.innerWidth <= 960;
    const pool = isPhone ? mobileItemRefs.current : menuItemRefs.current;
    return pool.filter((el): el is HTMLButtonElement => Boolean(el && el.offsetParent !== null));
  }

  function closeAndReturnFocus() {
    const isPhone = typeof window !== "undefined" && window.innerWidth <= 960;
    setItemsOpen(false);
    if (isPhone) mobileTriggerRef.current?.focus();
    else triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!itemsOpen) return;
    const firstItems = visibleMenuItems();
    firstItems[0]?.focus();
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      const inDesktop = dropdownRef.current?.contains(target);
      const inMobile = mobilePanelRef.current?.contains(target);
      const inMobileBtn = mobileTriggerRef.current?.contains(target);
      if (!inDesktop && !inMobile && !inMobileBtn) {
        setItemsOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closeAndReturnFocus();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        const list = visibleMenuItems();
        if (!list.length) return;
        e.preventDefault();
        const cur = list.indexOf(document.activeElement as HTMLButtonElement);
        let next = 0;
        if (e.key === "Home") next = 0;
        else if (e.key === "End") next = list.length - 1;
        else if (e.key === "ArrowDown") next = cur < 0 ? 0 : (cur + 1) % list.length;
        else next = cur <= 0 ? list.length - 1 : cur - 1;
        list[next]?.focus();
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [itemsOpen]);

  function pickCategory(cat: string) {
    onSelectCategory(cat);
    closeAndReturnFocus();
    const el = document.getElementById("ne-catalog");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <header
      className="ne-header"
      data-pc-section="header"
      data-editor-section={isPreview ? "header" : undefined}
      style={ownHeader}
    >
      <div className="ne-header-inner">
        <div className="ne-brand-wrap">
          {backHref ? (
            <a href={backHref} className="ne-icon-btn ne-mobile-only" aria-label={say("Back to stall")}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5M11 18l-6-6 6-6" />
              </svg>
            </a>
          ) : null}
          <a href={homeHref} className="ne-brand">
            {avatar ? <img src={avatar} alt="" className="ne-brand-mark" /> : null}
            <span className="ne-brand-name">{name}</span>
          </a>
        </div>

        <nav className="ne-nav ne-desktop-only" aria-label={say("Stall navigation")}>
          <a href={homeHref} className="ne-nav-link" onClick={() => onSelectCategory("All")}>
            {homeLabel}
          </a>
          <div className="ne-dropdown" ref={dropdownRef}>
            <button
              ref={triggerRef}
              type="button"
              className="ne-nav-link ne-dropdown-trigger"
              aria-expanded={itemsOpen}
              aria-haspopup="menu"
              onClick={() => setItemsOpen((v) => !v)}
              onKeyDown={(e) => {
                if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !itemsOpen) {
                  e.preventDefault();
                  setItemsOpen(true);
                }
              }}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={itemsOpen ? "m4 10 4-4 4 4" : "m4 6 4 4 4-4"} />
              </svg>
              <span>{itemsLabel}</span>
            </button>
            {itemsOpen ? (
              <div className="ne-dropdown-menu" role="menu">
                <button
                  ref={(el) => { menuItemRefs.current[0] = el; }}
                  type="button"
                  role="menuitem"
                  className={`ne-dropdown-item${activeCategory === "All" ? " is-active" : ""}`}
                  onClick={() => pickCategory("All")}
                >
                  {allLabel}
                </button>
                {navCategories.map((cat, idx) => (
                  <button
                    key={cat}
                    ref={(el) => { menuItemRefs.current[idx + 1] = el; }}
                    type="button"
                    role="menuitem"
                    className={`ne-dropdown-item${activeCategory === cat ? " is-active" : ""}`}
                    onClick={() => pickCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <a href={`${homeHref}#ne-catalog`} className="ne-nav-link" onClick={() => onSelectCategory("All")}>
            {allLabel}
          </a>
        </nav>

        <div className="ne-header-actions">
          <button
            ref={mobileTriggerRef}
            type="button"
            className="ne-icon-btn ne-mobile-only ne-menu-toggle"
            aria-label={itemsOpen ? "Close menu" : "Open menu"}
            aria-expanded={itemsOpen}
            onClick={() => setItemsOpen((v) => !v)}
          >
            {itemsOpen ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>

          {onShare ? (
            <button type="button" className="ne-icon-btn ne-desktop-only" aria-label={say("Share stall")} onClick={onShare}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="18" cy="5" r="2.5" />
                <circle cx="6" cy="12" r="2.5" />
                <circle cx="18" cy="19" r="2.5" />
                <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
              </svg>
            </button>
          ) : null}

          <button
            type="button"
            className="ne-icon-btn ne-cart-btn"
            aria-label={`Open cart, ${count} ${count === 1 ? "item" : "items"}`}
            onClick={() => cart.setOpen(true)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 8h12l1 12H5L6 8Z" />
              <path d="M9 8V6a3 3 0 0 1 6 0v2" />
            </svg>
            {count > 0 ? <span className="ne-cart-count">{count}</span> : null}
          </button>
        </div>
      </div>

      {itemsOpen ? (
        <div ref={mobilePanelRef} className="ne-mobile-panel ne-mobile-only" role="menu">
          <div className="ne-mobile-panel-head">
            <span>{itemsLabel}</span>
            <button type="button" className="ne-icon-btn" aria-label="Close items menu" onClick={closeAndReturnFocus}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m4 10 4-4 4 4" />
              </svg>
            </button>
          </div>
          <button
            ref={(el) => { mobileItemRefs.current[0] = el; }}
            type="button"
            role="menuitem"
            className={`ne-mobile-item${activeCategory === "All" ? " is-active" : ""}`}
            onClick={() => pickCategory("All")}
          >
            {allLabel}
          </button>
          {navCategories.map((cat, idx) => (
            <button
              key={cat}
              ref={(el) => { mobileItemRefs.current[idx + 1] = el; }}
              type="button"
              role="menuitem"
              className={`ne-mobile-item${activeCategory === cat ? " is-active" : ""}`}
              onClick={() => pickCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      ) : null}
    </header>
  );
}
