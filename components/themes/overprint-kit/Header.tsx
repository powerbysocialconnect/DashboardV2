"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { useDialogKeys } from "@/components/themes/shared/useDialogKeys";
import { editable, kitHref, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import Icon from "./icons";
import BrandMark from "./logo";
import { openOffer, useOffer } from "./offer";

const childrenOf = (page: NavPage): NavPage[] => (Array.isArray(page.children) ? page.children : []);

function Announcement() {
  const s = useKitSection("announcement_bar");
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const offer = useOffer();
  if (!s.type || s.enabled === false) return null;
  const first = str(s.text).trim();
  const second = str(s.marqueeSecondText).trim();
  if (!first && !second) return null;
  const href = kitHref(s.linkUrl, getStoreLink);
  const scroll = s.scroll !== false;

  // Only the first copy is read out and can be tapped; the others keep the strip moving.
  const message = (live: boolean, key: "text" | "marqueeSecondText", words: string) => {
    const content = <span {...(live ? editable(isPreview, key) : {})}>{words}</span>;
    if (live && key === "text" && href) {
      return (
        <Link className="op-announcement__item" href={href}>
          {content}
        </Link>
      );
    }
    if (live && key === "marqueeSecondText" && offer.enabled) {
      return (
        <button type="button" className="op-announcement__item op-announcement__trigger" onClick={openOffer}>
          {content}
        </button>
      );
    }
    return <span className="op-announcement__item">{content}</span>;
  };

  const group = (index: number) => (
    <div key={index} className="op-marquee-group" aria-hidden={index > 0 || undefined}>
      {(scroll ? [0, 1] : [0]).map((copy) => {
        const live = index === 0 && copy === 0;
        return (
          <React.Fragment key={copy}>
            {first ? message(live, "text", first) : null}
            {first && (second || scroll) ? <span className="op-announcement__divider" aria-hidden="true" /> : null}
            {second ? message(live, "marqueeSecondText", second) : null}
            {second && scroll ? <span className="op-announcement__divider" aria-hidden="true" /> : null}
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <div
      className={`op-announcement${scroll ? "" : " is-still"}`}
      data-editor-section={isPreview ? "announcement_bar" : undefined}
      role="region"
      aria-label="Store announcements"
    >
      <div className="op-marquee-track op-announcement__track">{(scroll ? [0, 1, 2] : [0]).map(group)}</div>
    </div>
  );
}

function MenuRow({ page, className, arrow, onClick }: { page: NavPage; className: string; arrow: React.ReactNode; onClick: () => void }) {
  const getStoreLink = useStoreLink();
  const pathname = usePathname();
  const { href, external, openInNewTab } = resolveNavPageLink(page, getStoreLink);
  const target = openInNewTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
  const inside = (
    <>
      <span>{page.title}</span>
      {arrow}
    </>
  );
  return external || href.startsWith("#") ? (
    <a href={href} className={className} onClick={onClick} {...target}>
      {inside}
    </a>
  ) : (
    <Link href={href} className={className} onClick={onClick} aria-current={href === pathname ? "page" : undefined} {...target}>
      {inside}
    </Link>
  );
}

export default function OverprintHeader() {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode, wishlistEnabled } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = usePathname();
  const t = useUIStrings();
  const { openCart, openSearch } = useUI();
  const { itemCount } = useCart();
  const wishlist = useWishlist(store?.id ?? null);
  const [menuOpen, setMenuOpen] = useState(false);
  const firstGroup = headerPages.findIndex((page: NavPage) => childrenOf(page).length > 0);
  const [openGroup, setOpenGroup] = useState<number>(firstGroup);
  const rootRef = useRef<HTMLElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useDialogKeys(menuOpen, rootRef, closeMenu);

  const typed = str(h.logoText).trim();
  const sampleName = useKitDefault("header", "logoText");
  const brandName = (typed && typed !== sampleName ? typed : str(store?.name)) || typed || "DEAD REGISTER";
  const showWishlist = !isSiteMode && wishlistEnabled && h.showWishlist !== false;
  const account = useShopperAccount(h);
  const saved = showWishlist ? wishlist.count : 0;
  const wishWord = t.wishlist || "Wishlist";

  useEffect(() => setMenuOpen(false), [pathname]);

  if (h.enabled === false) return <Announcement />;

  return (
    <>
      <Announcement />
      <header
        className={`op-site-header${menuOpen ? " is-overlay-open" : ""}`}
        ref={rootRef}
        tabIndex={-1}
        data-sticky={h.sticky !== false || undefined}
        data-editor-section={isPreview ? "header" : undefined}
      >
        <div className="op-site-header__inner">
          <div className="op-site-header__left">
            <button
              type="button"
              className="op-header-menu-btn"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <Icon name="menu" className="op-icon--menu" />
              <Icon name="close" className="op-icon--close" />
              <span className="op-header-menu-btn__label" {...editable(isPreview, "menuLabel")}>
                {str(h.menuLabel) || "MENU"}
              </span>
            </button>
          </div>

          <Link href={getStoreLink("/")} className="op-site-logo" onClick={closeMenu} aria-label={`${brandName} home`}>
            <BrandMark store={store} brandName={brandName} ink="ink" width={116} height={58} textClassName="op-logo-text" textProps={editable(isPreview, "logoText")} />
          </Link>

          <div className="op-site-header__right">
            {!isSiteMode ? (
              <>
                <button
                  type="button"
                  className="op-icon-btn"
                  aria-label={str(h.searchLabel) || t.searchProducts || "Search products"}
                  onClick={() => {
                    closeMenu();
                    openSearch();
                  }}
                >
                  <Icon name="search" />
                </button>
                {showWishlist ? <WishlistLink className="op-icon-btn op-wishlist-btn" icon={<Icon name="heart" />} countClassName="op-count-badge" onClick={closeMenu} /> : null}
                {account ? (
                  <a href={account.href} className="op-icon-btn op-account-btn" aria-label={account.label} onClick={closeMenu}>
                    <Icon name="account" />
                  </a>
                ) : null}
                <button
                  type="button"
                  className="op-icon-btn"
                  aria-label={`${str(h.bagLabel) || "Cart"} (${itemCount})`}
                  onClick={() => {
                    closeMenu();
                    openCart();
                  }}
                >
                  <Icon name="bag" />
                  {itemCount > 0 ? <span className="op-count-badge">{itemCount}</span> : null}
                </button>
              </>
            ) : null}
          </div>
        </div>

        {menuOpen ? (
          <>
            <div className="op-overlay-backdrop" onClick={closeMenu} aria-hidden="true" />
            <nav className="op-nav-drawer" aria-label={str(h.menuLabel) || "Menu"}>
              <div className="op-nav-drawer__inner">
                {str(h.menuHeading) ? (
                  <div className="op-nav-drawer__heading" {...editable(isPreview, "menuHeading")}>
                    {str(h.menuHeading)}
                  </div>
                ) : null}
                <ul className="op-nav-list">
                  {headerPages.map((page: NavPage, i: number) => {
                    const subs = childrenOf(page);
                    if (subs.length === 0) {
                      return (
                        <li key={`${page.title}-${i}`} className="op-nav-item">
                          <MenuRow page={page} className="op-nav-row" onClick={closeMenu} arrow={<Icon name="right" className="op-nav-arrow" />} />
                        </li>
                      );
                    }
                    const isOpen = openGroup === i;
                    return (
                      <li key={`${page.title}-${i}`} className="op-nav-item op-nav-item--group">
                        <button type="button" className="op-nav-row op-nav-row--parent" aria-expanded={isOpen} onClick={() => setOpenGroup(isOpen ? -1 : i)}>
                          <span>{page.title}</span>
                          <Icon name="up" className="op-nav-arrow op-nav-arrow--chevron" />
                        </button>
                        {isOpen ? (
                          <ul className="op-nav-submenu">
                            {subs.map((sub, j) => (
                              <li key={`${sub.title}-${j}`}>
                                <MenuRow page={sub} className="op-nav-subrow" onClick={closeMenu} arrow={<Icon name="up-right" className="op-nav-subarrow" />} />
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                {showWishlist || account ? (
                  <div className="op-nav-drawer__mobile-foot">
                    {showWishlist ? (
                      <Link href={getStoreLink("/wishlist")} className="op-nav-row op-nav-row--wishlist" onClick={closeMenu}>
                        <span className="op-nav-wishlist-label">
                          <Icon name="heart" />
                          <span>{saved > 0 ? `${wishWord} (${saved})` : wishWord}</span>
                        </span>
                      </Link>
                    ) : null}
                    {account ? (
                      <a href={account.href} className="op-nav-row op-nav-row--account" onClick={closeMenu}>
                        <span className="op-nav-wishlist-label">
                          <Icon name="account" />
                          <span>{account.label}</span>
                        </span>
                      </a>
                    ) : null}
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
