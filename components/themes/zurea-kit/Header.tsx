"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { parseSubLinks } from "./shared";
import Icon from "./icons";

interface MenuItem {
  key: string;
  label: string;
  href: string;
  external?: boolean;
  openInNewTab?: boolean;
  children: Array<{ key: string; label: string; href: string; external?: boolean; openInNewTab?: boolean }>;
}

const childrenOf = (page: NavPage): NavPage[] => (Array.isArray(page.children) ? page.children : []);

function AnnouncementBar() {
  const s = useKitSection("announcement_bar");
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  if (s.enabled === false) return null;

  const leftText = str(s.text).trim();
  const linkLabel = str(s.linkLabel).trim();
  const linkHref = kitHref(s.linkUrl, getStoreLink);
  const rightText = s.showRightLabel ? str(s.rightLabel).trim() : "";
  const rightHref = kitHref(s.rightUrl, getStoreLink);
  if (!leftText && !rightText) return null;

  const style: React.CSSProperties = {
    ...(str(s.bgColor) ? { background: str(s.bgColor) } : {}),
    ...(str(s.textColor) ? { color: str(s.textColor) } : {}),
  };

  return (
    <EditorSectionMarker sectionId="announcement_bar" isPreview={isPreview} section={s}>
    <div
      className="zu-announcement"
      style={style}
      role="region"
      aria-label="Store announcements"
    >
      <div className="zu-announcement-inner">
        <span className="zu-announcement-left">
          <span {...editable(isPreview, "text")}>{leftText}</span>
          {linkLabel && linkHref ? (
            <Link className="zu-announcement-link" href={linkHref} {...editable(isPreview, "linkLabel")}>
              {linkLabel}
            </Link>
          ) : null}
        </span>
        {rightText ? (
          rightHref ? (
            <Link className="zu-announcement-locale" href={rightHref} {...editable(isPreview, "rightLabel")}>
              {rightText}
            </Link>
          ) : (
            <span className="zu-announcement-locale" {...editable(isPreview, "rightLabel")}>
              {rightText}
            </span>
          )
        ) : null}
      </div>
    </div>
    </EditorSectionMarker>
  );
}

export default function ZureaHeader() {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode, wishlistEnabled } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = usePathname();
  const { openCart, openSearch, isSearchOpen, closeSearch } = useUI();
  const { itemCount } = useCart();
  const wishlist = useWishlist(store?.id ?? null);
  const account = useShopperAccount(h);

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSubs, setMobileSubs] = useState<Record<string, boolean>>({});
  const headerRef = useRef<HTMLElement>(null);

  const showWishlist = !isSiteMode && wishlistEnabled !== false && h.showWishlist !== false;
  const showSearch = h.showSearch !== false;
  const showAccount = h.showAccount === true && Boolean(account);
  const brandName = str(h.logoText).trim() || str(store?.name) || "ZUREA";
  const logoUrl = str(h.logoUrl).trim();
  const cartLabel = str(h.cartLabel, "Cart");

  const menuItems = useMemo<MenuItem[]>(() => {
    if (headerPages.length > 0) {
      return headerPages.map((page: NavPage, i: number) => {
        const res = resolveNavPageLink(page, getStoreLink);
        const kids = childrenOf(page).map((child, j) => {
          const cRes = resolveNavPageLink(child, getStoreLink);
          return {
            key: `m-${i}-${j}`,
            label: child.title,
            href: cRes.href,
            external: cRes.external,
            openInNewTab: cRes.openInNewTab,
          };
        });
        return {
          key: `m-${i}`,
          label: page.title,
          href: res.href,
          external: res.external,
          openInNewTab: res.openInNewTab,
          children: kids,
        };
      });
    }
    return list(h.defaultMenu)
      .filter((row) => str(row.label).trim())
      .map((row, i) => {
        const kids = parseSubLinks(row.subLinks).map((sub, j) => ({
          key: `d-${i}-${j}`,
          label: sub.label,
          href: kitHref(sub.link, getStoreLink),
        }));
        return {
          key: `d-${i}`,
          label: str(row.label),
          href: kitHref(row.link || "/", getStoreLink),
          children: kids,
        };
      });
  }, [headerPages, h.defaultMenu, getStoreLink]);

  useEffect(() => {
    const firstDrop = menuItems.find((m) => m.children.length > 0);
    if (firstDrop && Object.keys(mobileSubs).length === 0) {
      setMobileSubs({ [firstDrop.key]: true });
    }
  }, [menuItems, mobileSubs]);

  const closeAll = useCallback(() => {
    setOpenDropdown(null);
    setMobileOpen(false);
    if (isSearchOpen && typeof closeSearch === "function") closeSearch();
  }, [isSearchOpen, closeSearch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenDropdown(null);
        setMobileOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, []);

  useEffect(() => {
    setOpenDropdown(null);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 960px)");
    const onChange = () => {
      setOpenDropdown(null);
      setMobileOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  /* The design places a short menu at a fixed optical position; anything longer flows and wraps. */
  const fitsDesignNav =
    !logoUrl &&
    brandName.length <= 10 &&
    menuItems.length <= 5 &&
    menuItems.reduce((total, item) => total + item.label.length, 0) <= 34;

  const cartStyle: React.CSSProperties = {
    ...(str(h.cartBg) ? { background: str(h.cartBg) } : {}),
    ...(str(h.cartText) ? { color: str(h.cartText) } : {}),
  };

  return (
    <>
      <AnnouncementBar />
      <header ref={headerRef} className="zu-site-header" data-editor-section={isPreview ? "header" : undefined}>
        <div className="zu-header-bar">
          <div className="zu-header-left">
            <button
              type="button"
              className="zu-menu-toggle"
              aria-label={mobileOpen ? str(h.closeMenuLabel, "Close menu") : str(h.menuLabel, "Open menu")}
              aria-expanded={mobileOpen}
              aria-controls="zu-mobile-menu"
              onClick={() => {
                setOpenDropdown(null);
                setMobileOpen((o) => !o);
              }}
            >
              <Icon name={mobileOpen ? "close" : "menu"} size={23} />
            </button>
            <Link className={`zu-wordmark${logoUrl ? " zu-wordmark--logo" : brandName.length > 10 ? " zu-wordmark--long" : ""}`} href={getStoreLink("/")} aria-label={`${brandName} home`}>
              {logoUrl ? (
                <img src={logoUrl} alt={brandName} className="zu-wordmark-img" />
              ) : (
                <span {...editable(isPreview, "logoText")}>{brandName}</span>
              )}
            </Link>
          </div>

          <nav className={`zu-desktop-nav${fitsDesignNav ? " zu-desktop-nav--design" : ""}`} aria-label="Main">
            {menuItems.map((item) => {
              if (item.children.length === 0) {
                return (
                  <div key={item.key} className="zu-nav-item">
                    {item.external ? (
                      <a
                        className="zu-nav-link"
                        href={item.href}
                        target={item.openInNewTab ? "_blank" : undefined}
                        rel={item.openInNewTab ? "noopener noreferrer" : undefined}
                      >
                        {item.label}
                      </a>
                    ) : (
                      <Link className="zu-nav-link" href={item.href}>
                        {item.label}
                      </Link>
                    )}
                  </div>
                );
              }
              const expanded = openDropdown === item.key;
              return (
                <div key={item.key} className="zu-nav-item">
                  <button
                    type="button"
                    className="zu-nav-link"
                    aria-expanded={expanded}
                    aria-controls={`zu-dd-${item.key}`}
                    onClick={() => setOpenDropdown((cur) => (cur === item.key ? null : item.key))}
                  >
                    <span>{item.label}</span>
                    <Icon name="down" size={13} className="zu-chev" />
                  </button>
                  {expanded ? (
                    <div id={`zu-dd-${item.key}`} className="zu-dropdown-panel">
                      {item.children.map((sub) => (
                        <Link key={sub.key} href={sub.href} onClick={closeAll}>
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>

          <div className="zu-header-actions">
            {showSearch ? (
              <button
                type="button"
                className="zu-icon-btn zu-search-btn"
                aria-label={str(h.searchLabel, "Search")}
                aria-expanded={isSearchOpen}
                onClick={() => {
                  setOpenDropdown(null);
                  setMobileOpen(false);
                  if (isSearchOpen && typeof closeSearch === "function") closeSearch();
                  else openSearch();
                }}
              >
                <Icon name="search" size={22} />
              </button>
            ) : null}

            {showWishlist ? (
              <WishlistLink className="zu-icon-btn zu-wish-header-btn" countClassName="zu-wish-badge" icon={<Icon name="heart" size={21} />} />
            ) : null}

            {showAccount && account ? ( <Link className="zu-icon-btn" href={account.href} aria-label={account.label || "Account"}>
                <Icon name="account" size={21} />
              </Link>
            ) : null}

            {!isSiteMode ? (
              <button
                type="button"
                className="zu-cart-btn"
                style={cartStyle}
                aria-label={itemCount ? `${cartLabel}, ${itemCount} item${itemCount === 1 ? "" : "s"}` : `${cartLabel}, empty`}
                onClick={() => {
                  setOpenDropdown(null);
                  setMobileOpen(false);
                  openCart();
                }}
              >
                <Icon name="cart" size={20} />
                <span>
                  {cartLabel}
                  <span className="zu-cart-sep"> -</span> <span>{itemCount}</span>
                </span>
              </button>
            ) : null}
          </div>
        </div>

        {mobileOpen ? (
          <nav id="zu-mobile-menu" className="zu-mobile-menu" aria-label="Mobile navigation">
            {menuItems.map((item) => {
              if (item.children.length === 0) {
                return (
                  <Link key={item.key} className="zu-mobile-menu-link" href={item.href} onClick={closeAll}>
                    {item.label}
                  </Link>
                );
              }
              const subOpen = Boolean(mobileSubs[item.key]);
              return (
                <React.Fragment key={item.key}>
                  <button
                    type="button"
                    className="zu-mobile-menu-toggle"
                    aria-expanded={subOpen}
                    aria-controls={`zu-mob-${item.key}`}
                    onClick={() => setMobileSubs((cur) => ({ ...cur, [item.key]: !cur[item.key] }))}
                  >
                    <span>{item.label}</span>
                    <Icon name="down" size={16} />
                  </button>
                  {subOpen ? (
                    <div id={`zu-mob-${item.key}`} className="zu-mobile-sub">
                      {item.children.map((sub, idx) => (
                        <Link
                          key={sub.key}
                          className={idx === 0 ? "is-highlighted" : undefined}
                          href={sub.href}
                          onClick={closeAll}
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </React.Fragment>
              );
            })}
            {showWishlist ? (
              <Link className="zu-mobile-menu-link" href={getStoreLink("/wishlist")} onClick={closeAll}>
                {str(h.wishlistLabel, "Wishlist")}
                {wishlist.count > 0 ? ` (${wishlist.count})` : ""}
              </Link>
            ) : null}
          </nav>
        ) : null}
      </header>
    </>
  );
}
