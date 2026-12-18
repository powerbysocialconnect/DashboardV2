"use client";

import React, { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { SearchPanel } from "./SearchPanel";
import { Icon, Monogram, Wordmark, cssVars, isOn, list, str, useBk, useBkLink, useBkSection, useBrand } from "./shared";

/** G4: announcement strip, drawn under the category menu. */
function AnnouncementBar() {
  const s = useBkSection("announcement_bar");
  const { page } = useBk();
  const link = useBkLink();
  const showOn = str(s.showOn, "all");
  if (!isOn(s) || !str(s.text).trim()) return null;
  if (showOn !== "all" && showOn !== page) return null;
  const target = s.linkLabel ? link({ label: s.linkLabel, url: s.linkUrl }) : null;
  return (
    <div className="bk-announcement" data-pc-announcement-bar="true" style={cssVars({ "--bk-ann-bg": s.sectionStyle?.backgroundColor || s.backgroundColor, "--bk-ann-text": s.sectionStyle?.textColor || s.textColor })}>
      {str(s.text)}
      {target ? (
        <>
          {" "}
          <a href={target}>{str(s.linkLabel)}</a>
        </>
      ) : null}
    </div>
  );
}

/** G1: utility links above the logo (desktop). */
function UtilityBar() {
  const s = useBkSection("bk_utility_bar");
  const link = useBkLink();
  if (!isOn(s)) return null;
  const links = list(s.links)
    .filter((l) => str(l.label))
    .map((l) => ({ label: str(l.label), url: link(l) }))
    .filter((l): l is { label: string; url: string } => Boolean(l.url));
  const right = s.rightLabel ? link({ label: s.rightLabel, url: s.rightUrl }) : null;
  if (links.length === 0 && !right) return null;
  return (
    <div className="bk-utility">
      {links.map((l, i) => (
        <a key={`${l.label}-${i}`} href={l.url}>
          {l.label}
        </a>
      ))}
      {right ? (
        <a className="bk-utility-right" href={right}>
          {str(s.rightLabel)}
        </a>
      ) : null}
    </div>
  );
}

/** G3: category menu; on mobile it opens from the menu button. */
function CategoryNav({ open, extras }: { open: boolean; extras?: React.ReactNode }) {
  const { headerPages, isPreview } = useStorefront();
  const s = useBkSection("bk_category_nav");
  const link = useBkLink();
  const hasOwnerMenu = Array.isArray(headerPages) && headerPages.length > 0 && !isPreview;

  if (hasOwnerMenu) {
    return (
      <nav
        id="bk-main-nav"
        className={`bk-main-nav${open ? " bk-nav-open" : ""}`}
        aria-label={str(s.ariaLabel) || "Main navigation"}
      >
        {headerPages.map((p, i) => (
          <StorefrontNavLink
            key={p.id || `${p.slug}-${i}`}
            page={p}
            allowDropdown
          />
        ))}
        {extras}
      </nav>
    );
  }

  const all = isOn(s) ? list(s.items).filter((l) => str(l.label)) : [];
  // Links that lead nowhere on a live store are left out; the highlight stays on the last
  // item the owner set, so a hidden "Sale" never passes its colour to another tab.
  const items = all
    .map((l, i) => ({ label: str(l.label), url: link(l), last: i === all.length - 1 }))
    .filter((l): l is { label: string; url: string; last: boolean } => Boolean(l.url));
  if (items.length === 0 && !extras) return null;
  return (
    <nav
      id="bk-main-nav"
      className={`bk-main-nav${open ? " bk-nav-open" : ""}`}
      aria-label={str(s.ariaLabel) || undefined}
    >
      {items.map((l, i) => (
        <a key={`${l.label}-${i}`} href={l.url} className={l.last && s.highlightLast !== false ? "bk-nav-highlight" : undefined}>
          {l.label}
        </a>
      ))}
      {extras}
    </nav>
  );
}

/** G2: header group (utility bar, logo row, category menu, announcement). */
export default function BeautyKlubHeader() {
  const router = useRouter();
  const { store, cartDrawerConfig, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const { page } = useBk();
  const h = useBkSection("header");
  const { openCart } = useUI();
  const { items } = useCart();
  const [navOpen, setNavOpen] = useState(false);
  // Beauty Klub draws its own search panel (G5) instead of the platform overlay.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchOpener = useRef<HTMLElement | null>(null);
  const openSearch = (from: HTMLElement) => {
    searchOpener.current = from;
    setNavOpen(false);
    setSearchOpen(true);
  };
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    searchOpener.current?.focus({ preventScroll: true });
  }, []);
  // search asks the server for this store's products, so it works on every page (collection, cart too)
  const showSearch = h.showSearch !== false && !isSiteMode;
  // There is no account page yet: the link shows only once it points somewhere other than the old "/orders" default (a 404).
  const accountUrl = str(h.accountUrl).trim();
  const showAccount = h.showAccount !== false && !isSiteMode && Boolean(accountUrl) && !/^\/orders\/?$/.test(accountUrl);

  const inner = page !== "home";
  const isProduct = page === "product";
  const textActions = h.iconStyle === "text";
  const count = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const brand = useBrand();
  const homeLabel = str(h.homeLabel) || brand.name || str(h.logoText);
  const [m1, m2] = brand.initials(h.monogramFirst, h.monogramSecond);
  const monogram = <Monogram first={m1} second={m2} />;
  const wordmark = (
    <span className="bk-inner-brand">
      <Wordmark text={brand.wordmark(h.wordmarkText)} />
      {h.tagline ? <small>{str(h.tagline)}</small> : null}
    </span>
  );
  const choice = str(inner ? h.innerLogo : h.homeLogo, inner ? "wordmark" : "monogram");
  let logo: React.ReactNode;
  if (h.useStoreLogo !== false && store?.logo_url) {
    logo = <img className="bk-store-logo" src={store.logo_url} alt="" />;
  } else if (choice === "wordmark") {
    logo = (
      <>
        <span className="bk-desktop-only">{wordmark}</span>
        <span className="bk-mobile-only">{monogram}</span>
      </>
    );
  } else {
    logo = monogram;
  }

  const onBag = () => {
    setSearchOpen(false);
    if (cartDrawerConfig?.cartType === "page") router.push(getStoreLink("/cart"));
    else openCart();
  };

  const onShare = async () => {
    try {
      if (navigator.share) await navigator.share({ title: document.title, url: window.location.href });
      else await navigator.clipboard?.writeText(window.location.href);
    } catch {
      /* the shopper closed the share sheet */
    }
  };

  const action = (name: "search" | "bag" | "account", label: string) =>
    textActions ? <span className="bk-action-text">{label}</span> : <Icon name={name} />;

  return (
    <header
      className={`bk-site-header${inner ? " bk-inner" : ""}`}
      data-sticky={h.sticky !== false ? "true" : "false"}
    >
      <div className="bk-container">
        <UtilityBar />
        <div className="bk-topnav">
          <div className="bk-left-actions">
            {isProduct ? (
              <a className="bk-mobile-only bk-icon-button" href={getStoreLink("/")} aria-label={str(h.backLabel)}>
                <Icon name="left" />
              </a>
            ) : null}
            {showSearch ? (
              <button
                type="button"
                className="bk-icon-button bk-search-trigger"
                aria-label={str(h.searchLabel)}
                aria-expanded={searchOpen}
                onClick={(e) => (searchOpen ? closeSearch() : openSearch(e.currentTarget))}
              >
                {action("search", str(h.searchLabel))}
              </button>
            ) : null}
          </div>
          <a href={getStoreLink("/")} className="bk-header-logo">
            {logo}
            {homeLabel ? <span className="bk-sr-only">{homeLabel}</span> : null}
          </a>
          <div className="bk-actions">
            {isProduct && h.showShareOnProduct !== false ? (
              <button type="button" className="bk-icon-button bk-mobile-only" aria-label={str(h.shareLabel)} onClick={onShare}>
                <Icon name="share" />
              </button>
            ) : null}
            {!isSiteMode ? (
              <WishlistLink
                display={textActions ? "text" : "icon"}
                className="bk-icon-button bk-wishlist-trigger"
              />
            ) : null}
            {h.showBag !== false && !isSiteMode ? (
              <button type="button" className="bk-icon-button bk-bag-trigger" aria-label={str(h.bagLabel)} onClick={onBag}>
                {action("bag", str(h.bagLabel))}
                {count > 0 ? <span className="bk-bag-count">{count}</span> : null}
              </button>
            ) : null}
            {showAccount ? (
              <a className="bk-icon-button bk-desktop-only" href={getStoreLink(accountUrl)} aria-label={str(h.accountLabel)}>
                {action("account", str(h.accountLabel))}
              </a>
            ) : null}
            {!isProduct ? (
              <button
                type="button"
                className="bk-icon-button bk-mobile-only"
                aria-label={str(h.menuLabel)}
                aria-expanded={navOpen}
                aria-controls="bk-main-nav"
                onClick={() => {
                  setSearchOpen(false);
                  setNavOpen((v) => !v);
                }}
              >
                <Icon name="menu" />
              </button>
            ) : null}
          </div>
        </div>
        <CategoryNav
          open={navOpen}
          extras={
            // Phones: the account link lives in the menu (search has its own icon in the header row).
            showAccount ? (
              <span className="bk-mobile-only bk-menu-extras">
                <a href={getStoreLink(accountUrl)}>
                  <Icon name="account" /> {str(h.accountLabel)}
                </a>
              </span>
            ) : null
          }
        />
      </div>
      <AnnouncementBar />
      {showSearch ? <SearchPanel open={searchOpen} onClose={closeSearch} /> : null}
    </header>
  );
}
