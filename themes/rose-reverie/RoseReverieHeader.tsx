"use client";

import React, { useEffect, useRef, useState } from "react";
import type { StallCategoryNode } from "@/lib/stalls/categories";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { siteWords } from "@/lib/stalls/siteWords";

export interface RoseReverieHeaderProps {
  announcementEnabled: boolean;
  announcementText: string;
  categories: string[];
  categoryTree?: StallCategoryNode[];
  activeCategory: string;
  onSelectCategory: (category: string) => void;
  onOpenSearch?: () => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
}

export function RoseReverieHeader({
  announcementEnabled,
  announcementText,
  categories,
  categoryTree,
  activeCategory,
  onSelectCategory,
  searchQuery = "",
  onSearchChange,
}: RoseReverieHeaderProps) {
  const { name, homeHref, cart, isPreview, sectionStyle, stall } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
  const [browseOpen, setBrowseOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const browseTriggerRef = useRef<HTMLButtonElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const searchButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const ownHeader = sectionStyle("header");

  function closeSearch() {
    setSearchOpen(false);
    onSearchChange?.("");
    searchButtonRef.current?.focus();
  }

  // Escape closes the phone menu or the search bar. It is skipped while the cart
  // drawer or the Browse dropdown is open, since those are the top layer.
  useEffect(() => {
    if (!menuOpen && !searchOpen) return;
    function handleEscape(e: KeyboardEvent) {
      if (e.key !== "Escape" || cart.open || browseOpen) return;
      if (menuOpen) {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      } else {
        closeSearch();
      }
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuOpen, searchOpen, cart.open, browseOpen, onSearchChange]);

  useEffect(() => {
    if (!browseOpen) return;
    const firstItem = menuItemRefs.current[0];
    if (firstItem) firstItem.focus();
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setBrowseOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setBrowseOpen(false);
        browseTriggerRef.current?.focus();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        const items = menuItemRefs.current.filter((el): el is HTMLButtonElement => Boolean(el));
        if (items.length === 0) return;
        e.preventDefault();
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        let next = 0;
        if (e.key === "Home") next = 0;
        else if (e.key === "End") next = items.length - 1;
        else if (e.key === "ArrowDown") next = current < 0 ? 0 : (current + 1) % items.length;
        else next = current <= 0 ? items.length - 1 : current - 1;
        items[next]?.focus();
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [browseOpen]);

  const navTree: StallCategoryNode[] =
    categoryTree && categoryTree.length > 0
      ? categoryTree
      : categories.map((name, i) => ({
          id: `flat-${i}`,
          name,
          slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          sortOrder: i + 1,
          children: [],
        }));
  const [openMobileMainId, setOpenMobileMainId] = useState<string | null>(null);
  const pickValue = (id: string, name: string) =>
    id.startsWith("sample-") || id.startsWith("flat-") ? name : id;
  const isSelected = (id: string, name: string) =>
    activeCategory !== "All" &&
    (activeCategory.toLowerCase() === id.toLowerCase() || activeCategory.toLowerCase() === name.toLowerCase());

  function pickCategory(cat: string) {
    onSelectCategory(cat);
    setBrowseOpen(false);
    setMenuOpen(false);
    browseTriggerRef.current?.focus();
    const el = document.getElementById("rr-catalog");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="rr-chrome">
      <header
        className="rr-header"
        data-pc-section="header"
        data-editor-section={isPreview ? "header" : undefined}
        style={ownHeader}
      >
        <div className="rr-header-top">
          <div className="rr-header-left">
            <button
              type="button"
              ref={menuButtonRef}
              className="rr-icon-btn rr-mobile-only"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>

            <button
              type="button"
              ref={searchButtonRef}
              className="rr-icon-btn rr-desktop-only"
              aria-label="Search items"
              aria-expanded={searchOpen}
              onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m20 20-4.2-4.2" />
              </svg>
            </button>
          </div>

          <a href={homeHref} className="rr-wordmark">
            {name}
          </a>

          <div className="rr-header-right">
            <button
              type="button"
              className="rr-cart-btn"
              onClick={() => cart.setOpen(true)}
              aria-label={`Open cart, ${count} ${count === 1 ? "item" : "items"}`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 8h12l1 12H5L6 8Z" />
                <path d="M9 8V6a3 3 0 0 1 6 0v2" />
              </svg>
              <span className="rr-cart-count">{count}</span>
            </button>
          </div>
        </div>

        <nav className="rr-nav rr-desktop-only" aria-label={say("Stall navigation")}>
          <a href={homeHref} className="rr-nav-link" onClick={() => onSelectCategory("All")}>
            Home
          </a>
          <div className="rr-nav-dropdown" ref={dropdownRef}>
            <button
              ref={browseTriggerRef}
              type="button"
              className="rr-nav-link rr-nav-trigger"
              aria-expanded={browseOpen}
              aria-haspopup="menu"
              onClick={() => setBrowseOpen((v) => !v)}
              onKeyDown={(e) => {
                if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !browseOpen) {
                  e.preventDefault();
                  setBrowseOpen(true);
                }
              }}
            >
              <span>Browse</span>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m4 6 4 4 4-4" />
              </svg>
            </button>
            {browseOpen ? (
              <div className="rr-nav-menu" role="menu">
                <button
                  ref={(el) => {
                    menuItemRefs.current[0] = el;
                  }}
                  type="button"
                  role="menuitem"
                  className={`rr-nav-item${activeCategory === "All" ? " is-active" : ""}`}
                  onClick={() => pickCategory("All")}
                >
                  All items
                </button>
                {(() => {
                  const flatEntries: Array<{ key: string; label: string; value: string; active: boolean; isSub: boolean }> = [];
                  for (const node of navTree) {
                    flatEntries.push({
                      key: node.id,
                      label: node.name,
                      value: pickValue(node.id, node.name),
                      active: isSelected(node.id, node.name),
                      isSub: false,
                    });
                    for (const sub of node.children) {
                      flatEntries.push({
                        key: sub.id,
                        label: sub.name,
                        value: pickValue(sub.id, sub.name),
                        active: isSelected(sub.id, sub.name),
                        isSub: true,
                      });
                    }
                  }
                  menuItemRefs.current.length = flatEntries.length + 1;
                  return flatEntries.map((entry, idx) => (
                    <button
                      key={entry.key}
                      ref={(el) => {
                        menuItemRefs.current[idx + 1] = el;
                      }}
                      type="button"
                      role="menuitem"
                      className={`rr-nav-item${entry.isSub ? " rr-nav-subitem" : ""}${entry.active ? " is-active" : ""}`}
                      onClick={() => pickCategory(entry.value)}
                    >
                      {entry.label}
                    </button>
                  ));
                })()}
              </div>
            ) : null}
          </div>
          <a href={`${homeHref}#rr-seller`} className="rr-nav-link">
            {say("About the stall")}
          </a>
        </nav>

        {searchOpen && onSearchChange ? (
          <div className="rr-search-bar">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={say("Search items in this stall...")}
              aria-label={say("Search items in this stall")}
              autoFocus
            />
            {searchQuery ? (
              <button type="button" className="rr-search-clear" onClick={() => onSearchChange("")}>
                Clear
              </button>
            ) : null}
          </div>
        ) : null}

        {menuOpen ? (
          <div className="rr-mobile-menu" role="dialog" aria-label={say("Stall menu")}>
            {onSearchChange ? (
              <div className="rr-mobile-search">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search items..."
                  aria-label="Search items"
                />
              </div>
            ) : null}
            <a href={homeHref} className="rr-mobile-link" onClick={() => { onSelectCategory("All"); setMenuOpen(false); }}>
              Home
            </a>
            <button type="button" className="rr-mobile-link" onClick={() => pickCategory("All")}>
              All items
            </button>
            {navTree.map((node) => {
              const hasKids = node.children.length > 0;
              const expanded = openMobileMainId === node.id;
              const mainVal = pickValue(node.id, node.name);
              return (
                <div key={node.id} className="rr-mobile-group">
                  <div className="rr-mobile-row">
                    <button type="button" className="rr-mobile-link" onClick={() => pickCategory(mainVal)}>
                      {node.name}
                    </button>
                    {hasKids ? (
                      <button
                        type="button"
                        className="rr-mobile-toggle"
                        aria-expanded={expanded}
                        aria-label={`${expanded ? "Collapse" : "Expand"} ${node.name}`}
                        onClick={() => setOpenMobileMainId(expanded ? null : node.id)}
                      >
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d={expanded ? "m4 10 4-4 4 4" : "m4 6 4 4 4-4"} />
                        </svg>
                      </button>
                    ) : null}
                  </div>
                  {hasKids && expanded ? (
                    <div className="rr-mobile-subs">
                      {node.children.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          className="rr-mobile-link rr-mobile-sublink"
                          onClick={() => pickCategory(pickValue(sub.id, sub.name))}
                        >
                          {sub.name}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <a href={`${homeHref}#rr-seller`} className="rr-mobile-link" onClick={() => setMenuOpen(false)}>
              {say("About the stall")}
            </a>
          </div>
        ) : null}
      </header>
    </div>
  );
}
