"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ArrowUpRight, ChevronUp, Heart, Menu, Search, ShoppingBag, X } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { MenuLink } from "@/components/themes/shop-kit/Header";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { editable, kitHref, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";

const childrenOf = (page: NavPage): NavPage[] => (Array.isArray(page.children) ? page.children : []);

function Announcement() {
  const s = useKitSection("announcement_bar");
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  if (!s.type || s.enabled === false) return null;
  const msg1 = str(s.message).trim();
  const msg2 = str(s.secondMessage).trim();
  const href = kitHref(s.linkUrl, getStoreLink);
  const scroll = s.scroll !== false;
  if (!msg1 && !msg2) return null;

  const items = [msg1, msg2].filter(Boolean);
  const renderGroup = (ariaHidden?: boolean) => (
    <div className="op-marquee-group" aria-hidden={ariaHidden || undefined}>
      {items.concat(items).map((msg, i) => (
        <React.Fragment key={`${msg}-${i}`}>
          {!ariaHidden && i === 0 && href ? (
            <Link className="op-ann-item" href={href}>
              <span {...editable(isPreview, "message")}>{msg}</span>
            </Link>
          ) : (
            <span className="op-ann-item" {...(!ariaHidden && i === 0 ? editable(isPreview, "message") : {})}>
              {msg}
            </span>
          )}
          <span className="op-ann-divider" aria-hidden="true" />
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <div
      className={`op-announcement${scroll ? " is-scrolling" : ""}`}
      data-editor-section={isPreview ? "announcement_bar" : undefined}
      role="region"
      aria-label="Store announcements"
    >
      <div className="op-marquee-track" tabIndex={scroll ? 0 : undefined}>
        {renderGroup(false)}
        {scroll ? renderGroup(true) : null}
        {scroll ? renderGroup(true) : null}
      </div>
    </div>
  );
}

export default function OverprintHeader() {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = usePathname();
  const { openCart, openSearch } = useUI();
  const { itemCount } = useCart();
  const wishlist = useWishlist(store?.id);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState<number | null>(0);
  const rootRef = useRef<HTMLElement>(null);
  const sampleLogo = useKitDefault("header", "logoText");

  const typed = str(h.logoText).trim();
  const brandName = (typed && typed !== sampleLogo ? typed : str(store?.name)) || typed || "DEAD REGISTER";
  const showWishlist = !isSiteMode && h.showWishlist !== false;
  const wishCount = wishlist?.count ?? 0;

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen]);

  if (h.enabled === false) return <Announcement />;

  const isDefaultDemoLogo = !store?.logo_url && brandName.toUpperCase() === "DEAD REGISTER";

  return (
    <>
      <Announcement />
      <header
        className={`op-header${menuOpen ? " is-overlay-open" : ""}`}
        ref={rootRef}
        data-sticky={h.sticky !== false || undefined}
        data-editor-section={isPreview ? "header" : undefined}
      >
        <div className="op-header-inner">
          <div className="op-header-left">
            <button
              type="button"
              className="op-menu-btn"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X size={22} strokeWidth={1.6} aria-hidden="true" /> : <Menu size={22} strokeWidth={1.6} aria-hidden="true" />}
              <span className="op-menu-label">{str(h.menuLabel) || "MENU"}</span>
            </button>
          </div>

          <Link href={getStoreLink("/")} className="op-logo" onClick={() => setMenuOpen(false)} aria-label={`${brandName} home`}>
            {store?.logo_url ? (
              <img src={store.logo_url} alt={brandName} />
            ) : isDefaultDemoLogo ? (
              <img src="/themes/overprint/logo/dead-register-stacked-ink.svg" alt={brandName} width={116} height={58} />
            ) : (
              <span className="op-logo-text" {...editable(isPreview, "logoText")}>
                {brandName}
              </span>
            )}
          </Link>

          <div className="op-header-right">
            {!isSiteMode ? (
              <>
                <button
                  type="button"
                  className="op-icon-btn"
                  aria-label={str(h.searchLabel) || "Search products"}
                  onClick={() => {
                    setMenuOpen(false);
                    openSearch();
                  }}
                >
                  <Search size={22} strokeWidth={1.6} aria-hidden="true" />
                </button>
                {showWishlist ? (
                  <WishlistLink className="op-icon-btn" />
                ) : null}
                <button
                  type="button"
                  className="op-icon-btn"
                  aria-label={`Cart (${itemCount} ${itemCount === 1 ? "item" : "items"})`}
                  onClick={() => {
                    setMenuOpen(false);
                    openCart();
                  }}
                >
                  <ShoppingBag size={22} strokeWidth={1.6} aria-hidden="true" />
                  {itemCount > 0 ? <span className="op-count-badge">{itemCount}</span> : null}
                </button>
              </>
            ) : null}
          </div>
        </div>

        {menuOpen ? (
          <>
            <div className="op-overlay-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
            <nav className="op-nav-drawer" aria-label="Store navigation">
              <div className="op-nav-drawer-inner">
                <div className="op-nav-heading">Shop</div>
                <ul className="op-nav-list">
                  {headerPages.map((page, idx) => {
                    const subs = childrenOf(page);
                    if (subs.length === 0) {
                      const { href, external } = resolveNavPageLink(page, getStoreLink);
                      return (
                        <li key={`${page.title}-${idx}`} className="op-nav-item">
                          <MenuLink
                            page={page}
                            className="op-nav-row"
                            onClick={() => setMenuOpen(false)}
                            aria-current={!external && href === pathname ? "page" : undefined}
                          />
                          <ArrowRight size={18} className="op-nav-arrow-icon" aria-hidden="true" />
                        </li>
                      );
                    }
                    const isOpen = expandedGroup === idx;
                    return (
                      <li key={`${page.title}-${idx}`} className="op-nav-item op-nav-item--group">
                        <button
                          type="button"
                          className="op-nav-row op-nav-row--parent"
                          aria-expanded={isOpen}
                          onClick={() => setExpandedGroup((v) => (v === idx ? null : idx))}
                        >
                          <span>{page.title}</span>
                          <ChevronUp size={18} className={`op-nav-chevron${isOpen ? "" : " is-closed"}`} aria-hidden="true" />
                        </button>
                        {isOpen ? (
                          <ul className="op-nav-submenu">
                            {subs.map((sub, i) => (
                              <li key={`${sub.title}-${i}`}>
                                <MenuLink page={sub} className="op-nav-subrow" onClick={() => setMenuOpen(false)} />
                                <ArrowUpRight size={16} className="op-nav-subarrow" aria-hidden="true" />
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                {showWishlist ? (
                  <div className="op-nav-mobile-foot">
                    <Link href={getStoreLink("/wishlist")} className="op-nav-row op-nav-row--wish" onClick={() => setMenuOpen(false)}>
                      <Heart size={19} strokeWidth={1.6} aria-hidden="true" />
                      <span>Wishlist ({wishCount})</span>
                    </Link>
                  </div>
                ) : null}
              </div>
            </nav>
          </>
        ) : null}
      </header>
    </>
  );
}
