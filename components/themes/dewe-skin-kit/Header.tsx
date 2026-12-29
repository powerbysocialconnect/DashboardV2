"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { MenuLink } from "@/components/themes/shop-kit/Header";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { Toast, useStoreName, useLiveLink } from "./shared";
import { kitHref } from "@/components/themes/shop-kit/shared";

const ICONS = "/themes/dewe-skin/header";

const childrenOf = (page: NavPage): NavPage[] => (Array.isArray(page.children) ? page.children : []);

const Chevron = () => (
  <svg className="chev" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m6 9 6 5 6-5" />
  </svg>
);

export default function DeweHeader() {
  const h = useKitSection("header");
  const bar = useKitSection("announcement_bar");
  const { store, headerPages: savedPages = [], isPreview, isSiteMode, wishlistEnabled } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = usePathname();
  const { openSearch, isSearchOpen } = useUI();
  const { items } = useCart();
  const wishlist = useWishlist(store?.id ?? null);
  const account = useShopperAccount(h);
  const name = useStoreName();
  const [open, setOpen] = useState<string>("");
  const [subClosed, setSubClosed] = useState<Record<number, boolean>>({});
  const root = useRef<HTMLElement>(null);

  const count = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const showWishlist = wishlistEnabled !== false && h.showWishlist !== false;
  const label = (key: string, fallback: string) => str(h[key]).trim() || fallback;
  const bagLabel = label("bagLabel", "Bag");
  const menuOpen = open === "menu";

  // Until the owner builds a menu in Dashboard > Menus, the design's own.
  const fallbackPages: NavPage[] = [
    {
      title: label("navShopLabel", "SHOP"),
      slug: "",
      href: "/collections/all",
      children: [
        { title: label("navAllLabel", "All Products"), slug: "", href: "/collections/all" },
        { title: label("navBestLabel", "Bestsellers"), slug: "", href: "/#bestsellers" },
        { title: label("navRoutineLabel", "Glass Skin Routine"), slug: "", href: "/#routine" },
      ],
    },
    { title: label("navCollectionsLabel", "COLLECTIONS"), slug: "", href: "/#collection" },
    { title: label("navAboutLabel", "ABOUT"), slug: "", href: "/#story" },
  ];
  const live = useLiveLink();
  const pages = (savedPages.length > 0 ? savedPages : fallbackPages)
    .filter((page) => live(page.href))
    .map((page) => (page.children ? { ...page, children: page.children.filter((child) => live(child.href)) } : page));

  useEffect(() => setOpen(""), [pathname]);

  // Escape or a click outside closes the open menu.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      root.current?.querySelector<HTMLElement>('[aria-expanded="true"][aria-haspopup]')?.focus();
      setOpen("");
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      if (open === "menu" ? !root.current?.contains(target) : !target.closest?.(".shop")) setOpen("");
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open]);

  const close = () => setOpen("");
  const firstParent = pages.findIndex((p) => childrenOf(p).length > 0);
  const wide = str(bar.wideText).trim();
  const message = str(bar.text);
  const linkLabel = str(bar.linkLabel).trim();
  const linkHref = linkLabel ? kitHref(bar.linkUrl, getStoreLink) : "";
  const barBg = str(bar.sectionStyle?.backgroundColor || bar.backgroundColor);
  const barInk = str(bar.sectionStyle?.textColor || bar.textColor);
  const announcement =
    bar.enabled !== false && (wide || message) ? (
      <div
        className="announce"
        data-pc-announcement-bar="true"
        data-editor-section={isPreview ? "announcement_bar" : undefined}
        style={{ background: barBg || undefined, color: barInk || undefined }}
      >
        {wide ? <span className="wide" {...editable(isPreview, "wideText")}>{wide}</span> : null}
        <span {...editable(isPreview, "text")}>{message}</span>
        {linkHref ? (
          <>
            {" "}
            <Link href={linkHref}>{linkLabel}</Link>
          </>
        ) : null}
      </div>
    ) : null;

  const toast = <Toast />;
  if (h.enabled === false) return <>{announcement}{toast}</>;

  return (
    <>
      {announcement}
      <header className={`site-header${showWishlist ? " has-heart" : ""}`} ref={root}>
        {/* Inside the header so the editor tags the header itself, not this hidden link. */}
        <a className="skip" href="#dewe-main">{label("skipLabel", "Skip to content")}</a>
        <div className="wrap bar">
          <nav className="nav" aria-label={label("menuLabel", "Menu")}>
            {pages.map((page, index) => {
              const key = `${page.title}-${index}`;
              if (childrenOf(page).length === 0) return <MenuLink key={key} page={page} onClick={close} />;
              const expanded = open === key;
              return (
                <div key={key} className="shop">
                  <button type="button" aria-haspopup="true" aria-expanded={expanded} onClick={() => setOpen(expanded ? "" : key)}>
                    {page.title}
                    <Chevron />
                  </button>
                  <div className="shop-panel" hidden={!expanded}>
                    {childrenOf(page).map((sub, i) => (
                      <MenuLink key={`${sub.title}-${i}`} page={sub} onClick={close} />
                    ))}
                  </div>
                </div>
              );
            })}
          </nav>
          <button
            type="button"
            className="icon menu-btn"
            aria-haspopup="true"
            aria-label={menuOpen ? label("closeLabel", "Close menu") : label("menuLabel", "Open menu")}
            aria-expanded={menuOpen}
            aria-controls="dewe-phone-menu"
            onClick={() => setOpen(menuOpen ? "" : "menu")}
          >
            <img className="i-open" src={`${ICONS}/menu.svg`} alt="" />
            <img className="i-close" src={`${ICONS}/close.svg`} alt="" />
          </button>
          <Link className="logo" href={getStoreLink("/")} style={{ "--logo-chars": Math.max(9, name.length) } as React.CSSProperties} onClick={close}>
            {store?.logo_url ? <img src={store.logo_url} alt={name} /> : <span {...editable(isPreview, "logoText")}>{name}</span>}
          </Link>
          <div className="icons">
            {!isSiteMode ? (
              <button type="button" className="icon i-search" aria-label={label("searchLabel", "Search")} aria-expanded={isSearchOpen} onClick={() => { close(); openSearch(); }}>
                <img src={`${ICONS}/search.svg`} alt="" />
              </button>
            ) : null}
            {showWishlist ? (
              <WishlistLink
                className="icon i-heart"
                countClassName="badge badge--heart"
                onClick={close}
                icon={
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 20 4.9 12.8a4.5 4.5 0 0 1 6.4-6.4l.7.7.7-.7a4.5 4.5 0 0 1 6.4 6.4Z" />
                  </svg>
                }
              />
            ) : null}
            {account ? (
              <a className="icon i-account" href={account.href} aria-label={account.label}>
                <img src={`${ICONS}/account.svg`} alt="" />
              </a>
            ) : null}
            {!isSiteMode ? (
              <Link className="icon i-bag" href={getStoreLink("/cart")} aria-label={`${bagLabel}, ${count}`} onClick={close}>
                <img src={`${ICONS}/bag.svg`} alt="" />
                {count > 0 ? <span className="badge">{count}</span> : null}
              </Link>
            ) : null}
          </div>
        </div>

        <nav id="dewe-phone-menu" className="phone-menu" aria-label={label("menuLabel", "Menu")} hidden={!menuOpen}>
          <div className="wrap">
            {pages.map((page, index) => {
              const key = `${page.title}-${index}`;
              if (childrenOf(page).length === 0) return <MenuLink key={key} page={page} className="top" onClick={close} />;
              // The first submenu is open to start with, as in the design.
              const expanded = subClosed[index] === undefined ? index === firstParent : !subClosed[index];
              return (
                <React.Fragment key={key}>
                  <button type="button" aria-expanded={expanded} onClick={() => setSubClosed((now) => ({ ...now, [index]: expanded }))}>
                    {page.title}
                    <Chevron />
                  </button>
                  <div className="phone-sub" hidden={!expanded}>
                    {childrenOf(page).map((sub, i) => (
                      <MenuLink key={`${sub.title}-${i}`} page={sub} onClick={close} />
                    ))}
                  </div>
                </React.Fragment>
              );
            })}
            {showWishlist ? (
              <Link className="top" href={getStoreLink("/wishlist")} onClick={close}>
                {label("wishlistLabel", "Wishlist")} ({wishlist.count})
              </Link>
            ) : null}
          </div>
        </nav>
      </header>
      {toast}
      <span id="dewe-main" tabIndex={-1} />
    </>
  );
}
