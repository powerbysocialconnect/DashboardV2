"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { STOREFRONT_LOGO_HEADER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { cn } from "@/lib/utils";

const IMG = "/themes/it-girl";

export default function ItGirlHeader() {
  const router = useRouter();
  const { store, headerPages, sections, cartDrawerConfig, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const { openCart, openSearch } = useUI();
  const { items } = useCart();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const [scrimTop, setScrimTop] = useState(96);

  const totalCount = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const headerSection = sections?.find((s: any) => s.type === "header") || {};
  const isSticky = headerSection.sticky === true;
  const storeName = store?.name || headerSection.logoText || "It Girl";
  const wordmarkUrl = headerSection.wordmarkImage || `${IMG}/header/it-girl-wordmark.svg`;
  const searchPlaceholder = headerSection.searchPlaceholder || t.searchPlaceholder || "Search";

  const handleCartClick = () => {
    if (cartDrawerConfig?.cartType === "page") {
      router.push(getStoreLink("/cart"));
    } else {
      openCart();
    }
  };

  const closeMobileMenu = (returnFocus = false) => {
    setMobileOpen(false);
    if (returnFocus) {
      requestAnimationFrame(() => menuBtnRef.current?.focus());
    }
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const updateScrim = () => {
      const rect = drawerRef.current?.getBoundingClientRect();
      if (rect) setScrimTop(Math.max(0, Math.round(rect.bottom)));
    };
    updateScrim();
    window.addEventListener("resize", updateScrim);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMobileMenu(true);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", updateScrim);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  const handleMobileSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    closeMobileMenu(false);
    if (q) {
      router.push(getStoreLink(`/collections/all?q=${encodeURIComponent(q)}`));
    } else {
      openSearch();
    }
  };

  return (
    <>
      <header
        className={cn(
          "ig-site-header",
          isSticky && "ig-header-sticky"
        )}
      >
        <div className="ig-header-main">
          <div className="ig-header-left">
            <button
              type="button"
              onClick={openSearch}
              aria-label={t.searchProducts}
              className="ig-icon-btn ig-desktop-only"
            >
              <img src={`${IMG}/icons/search.svg`} alt="" width={21} height={21} />
            </button>
            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => (mobileOpen ? closeMobileMenu(false) : setMobileOpen(true))}
              aria-expanded={mobileOpen}
              aria-controls="ig-mobile-drawer"
              aria-label={mobileOpen ? "Close menu" : t.menu}
              className="ig-icon-btn ig-mobile-only"
            >
              <img
                src={`${IMG}/icons/${mobileOpen ? "close" : "menu"}.svg`}
                alt=""
                width={22}
                height={22}
              />
            </button>
          </div>

          <Link
            href={getStoreLink("/")}
            className="ig-header-logo"
            aria-label={`${storeName} home`}
          >
            {store?.logo_url ? (
              <img
                src={store.logo_url}
                alt={storeName}
                className={cn(STOREFRONT_LOGO_HEADER_CLASSES, "max-h-[56px]")}
              />
            ) : isPreview ? (
              <img
                src={wordmarkUrl}
                alt={storeName}
                data-editor-field="wordmarkImage"
                className="ig-wordmark-img"
              />
            ) : (
              <span className="ig-header-wordmark-text">{storeName}</span>
            )}
          </Link>

          <div className="ig-header-right">
            <span className="ig-desktop-only">
              <WishlistLink display="icon" />
            </span>
            <button
              type="button"
              onClick={handleCartClick}
              aria-label={t.shoppingCart}
              className="ig-icon-btn"
            >
              <img src={`${IMG}/icons/bag.svg`} alt="" width={21} height={21} />
              {totalCount > 0 && (
                <span className="ig-bag-badge">{totalCount}</span>
              )}
            </button>
          </div>
        </div>

        {headerPages.length > 0 && (
          <nav className="ig-desktop-nav" aria-label="Primary">
            {headerPages.map((page, idx) => (
              <StorefrontNavLink
                key={page.id || `${page.slug}-${idx}`}
                page={page}
                allowDropdown
                className="ig-nav-link"
              />
            ))}
          </nav>
        )}

        {mobileOpen && (
          <div
            ref={drawerRef}
            id="ig-mobile-drawer"
            className="ig-mobile-drawer"
          >
            <form className="ig-mobile-search" onSubmit={handleMobileSearch} role="search">
              <img src={`${IMG}/icons/search.svg`} alt="" width={18} height={18} />
              <label htmlFor="ig-mobile-search-input" className="sr-only">
                Search
              </label>
              <input
                id="ig-mobile-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
              />
            </form>
            <nav aria-label="Mobile menu">
              <ul className="ig-mobile-nav-list">
                {headerPages.map((page, idx) => {
                  const hasChildren = Array.isArray((page as any).children) && (page as any).children.length > 0;
                  if (hasChildren) {
                    return (
                      <MobileDropdownItem
                        key={page.id || `${page.slug}-${idx}`}
                        page={page}
                        getStoreLink={getStoreLink}
                        onNavigate={() => closeMobileMenu(false)}
                      />
                    );
                  }
                  return (
                    <li
                      key={page.id || `${page.slug}-${idx}`}
                      className="ig-mobile-nav-item"
                      onClick={() => closeMobileMenu(false)}
                    >
                      <StorefrontNavLink
                        page={page}
                        className="ig-mobile-nav-link"
                      />
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        )}
      </header>

      {mobileOpen && (
        <div
          className="ig-mobile-scrim"
          style={{ top: `${scrimTop}px` }}
          aria-hidden="true"
          onClick={() => closeMobileMenu(true)}
        />
      )}
    </>
  );
}

function MobileDropdownItem({
  page,
  getStoreLink,
  onNavigate,
}: {
  page: any;
  getStoreLink: (path: string) => string;
  onNavigate: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const children = Array.isArray(page.children) ? page.children : [];

  return (
    <li className="ig-mobile-nav-item">
      <button
        type="button"
        className="ig-mobile-nav-trigger"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span>{page.title || page.label}</span>
        <img src={`${IMG}/icons/down.svg`} alt="" width={14} height={14} />
      </button>
      {expanded && (
        <ul className="ig-mobile-sublist">
          {children.map((child: any, cIdx: number) => (
            <li key={child.id || `${child.slug}-${cIdx}`}>
              <Link
                href={child.href?.startsWith("http") ? child.href : getStoreLink(child.href || `/${child.slug}`)}
                onClick={onNavigate}
              >
                {child.title || child.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
