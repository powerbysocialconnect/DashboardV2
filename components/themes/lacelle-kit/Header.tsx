"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BagIcon, ChevronIcon, CloseIcon, MenuIcon, SearchIcon, UserIcon } from "./icons";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { editable, kitHref, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { resolveNavPageLink, type NavPage } from "@/lib/menus/navPageHelpers";
import { buildBuyerPagesUrl } from "@/lib/stores/routing";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";

interface NavItem {
  title: string;
  slug?: string;
  href?: string;
  openInNewTab?: boolean;
  children?: NavItem[];
}

const STORE_NAME_WORD = "{store name}";

export default function Header() {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  const { itemCount } = useCart();
  const { openCart, openSearch } = useUI();
  const pathname = usePathname() ?? "";
  const [menuOpen, setMenuOpen] = useState(false);
  // The server sees the store's inner address, so the open page is marked once in the browser.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // The preview shows every page at one address, so the open page comes from its query.
  const [previewPage, setPreviewPage] = useState("home");
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [openMobileGroup, setOpenMobileGroup] = useState<string | null>(null);
  // The buyer account pages live on the PixeoCommerce site, not on the store's own address.
  const [buyerUrl, setBuyerUrl] = useState(() => buildBuyerPagesUrl("/buying", null));
  useEffect(() => setBuyerUrl(buildBuyerPagesUrl("/buying", window.location.host)), []);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const sampleLogo = useKitDefault("header", "logoText");

  useEffect(() => {
    setMenuOpen(false);
    setOpenDropdown(null);
  }, [pathname]);

  useEffect(() => {
    if (isPreview) setPreviewPage(new URLSearchParams(window.location.search).get("page") || "home");
  }, [isPreview, pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  if (h.enabled === false) return null;

  const typed = str(h.logoText).trim();
  const hasExplicitEmpty = "logoText" in h && str(h.logoText) === "";
  const storeName = str(store?.name).trim();
  // An untouched name arrives as "{store name}" on a live store; a cleared one arrives empty.
  const name = hasExplicitEmpty
    ? ""
    : typed && typed !== sampleLogo && typed !== STORE_NAME_WORD
      ? typed
      : storeName || (isPreview ? typed : "");
  const homeLabel = name || storeName || "Home";
  const subtext = str(h.logoSubtext).trim();
  const logoImg = str(h.logoImage).trim() || str(store?.logo_url).trim();
  const accountHref = kitHref(h.accountLink, getStoreLink) || buyerUrl;
  const showSearch = !isSiteMode && h.showSearch !== false;
  const showWishlist = !isSiteMode && h.showWishlist !== false;
  const showAccount = h.showAccount !== false;

  const rawPages = headerPages as NavItem[];
  const navPages: NavItem[] =
    rawPages.length > 0 || isSiteMode
      ? rawPages
      : [
          { title: "Home", href: "/" },
          { title: "Shop", href: "/collections/all" },
          { title: "Contact", href: "/contact" },
        ].filter((item) => isPreview || !isUnpublishedPageLink(item.href, settings?.publishedPageSlugs));

  const resolveLink = (item: NavItem) =>
    resolveNavPageLink(
      {
        title: item.title,
        slug: item.slug ?? "",
        href: item.href,
        openInNewTab: item.openInNewTab,
      } satisfies NavPage,
      getStoreLink
    );

  const renderNavLink = (
    item: NavItem,
    className: string | undefined,
    extraProps?: { "aria-current"?: "page"; onClick?: () => void }
  ) => {
    const resolved = resolveLink(item);
    if (resolved.external || resolved.openInNewTab) {
      return (
        <a
          key={item.title}
          href={resolved.href}
          className={className}
          target={resolved.openInNewTab ? "_blank" : undefined}
          rel={resolved.openInNewTab ? "noopener noreferrer" : undefined}
          {...extraProps}
        >
          {item.title}
        </a>
      );
    }
    return (
      <Link key={item.title} href={resolved.href} className={className} {...extraProps}>
        {item.title}
      </Link>
    );
  };

  return (
    <EditorSectionMarker sectionId={String(h.id || "header")} isPreview={Boolean(isPreview)} section={h}>
      <header className="lc-header" data-sticky={h.sticky !== false ? "true" : "false"}>
        <div className="lc-hd-row">
          <div className="lc-hd-left">
            <button
              ref={menuBtnRef}
              type="button"
              className="lc-icon-btn lc-hd-menu"
              aria-label={str(h.menuLabel) || "Open menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <MenuIcon size={23} />
            </button>
            {showSearch ? (
              <button
                type="button"
                className="lc-icon-btn lc-hd-search-desktop"
                aria-label={str(h.searchLabel) || "Search"}
                onClick={openSearch}
              >
                <SearchIcon size={23} />
              </button>
            ) : null}
          </div>

          <Link href={getStoreLink("/")} className="lc-logo" data-alone={!logoImg && !subtext ? "true" : undefined} style={{ "--lc-letters": Math.max(name.length, 1) } as React.CSSProperties} aria-label={homeLabel}>
            {logoImg ? (
              <img src={logoImg} alt={homeLabel} />
            ) : (
              <>
                {name ? (
                  <span className="lc-logo-word" {...editable(Boolean(isPreview), "logoText")}>
                    {name}
                  </span>
                ) : null}
                {subtext ? (
                  <span className="lc-logo-sub" {...editable(Boolean(isPreview), "logoSubtext")}>
                    {subtext}
                  </span>
                ) : null}
              </>
            )}
          </Link>

          <div className="lc-hd-right">
            {showWishlist ? <WishlistLink display="icon" className="lc-icon-btn" /> : null}
            {showAccount ? (
              <Link href={accountHref} className="lc-icon-btn lc-hd-account" aria-label={str(h.accountLabel) || "Account"}>
                <UserIcon size={23} />
              </Link>
            ) : null}
            {!isSiteMode ? (
              <button
                type="button"
                className="lc-icon-btn"
                aria-label={`${str(h.bagLabel) || "Open bag"}${itemCount > 0 ? ` (${itemCount})` : ""}`}
                onClick={openCart}
              >
                <BagIcon size={23} />
                {itemCount > 0 ? <span className="lc-count-badge">{itemCount}</span> : null}
              </button>
            ) : null}
          </div>
        </div>

        <nav className="lc-hd-nav" aria-label="Main">
          {navPages.map((item) => {
            const hasChildren = Array.isArray(item.children) && item.children.length > 0;
            const resolved = resolveLink(item);
            const href = resolved.href;
            const homeHref = getStoreLink("/");
            const isHome = !resolved.external && href === homeHref;
            const inPreviewRoute = isPreview && /^\/theme-preview\/[^/]+\/?$/.test(pathname);
            // Like the demo, the shop link stays underlined on every product page.
            const onProduct = inPreviewRoute
              ? previewPage === "product" || previewPage === "collection"
              : pathname.startsWith(getStoreLink("/product/"));
            const active =
              !resolved.external &&
              (isHome
                ? pathname === homeHref || (inPreviewRoute && previewPage === "home")
                : pathname === href ||
                  pathname.startsWith(`${href}/`) ||
                  (onProduct && href === getStoreLink("/collections/all")));
            if (hasChildren) {
              const isOpen = openDropdown === item.title;
              return (
                <div
                  key={item.title}
                  className="lc-nav-item"
                  onMouseEnter={() => setOpenDropdown(item.title)}
                  onMouseLeave={() => setOpenDropdown(null)}
                >
                  <button
                    type="button"
                    className="lc-nav-link"
                    aria-expanded={isOpen}
                    onClick={() => setOpenDropdown(isOpen ? null : item.title)}
                  >
                    <span>{item.title}</span>
                    <ChevronIcon size={15} />
                  </button>
                  {isOpen ? (
                    <div className="lc-dropdown">
                      {item.children!.map((child) =>
                        renderNavLink(child, undefined, { onClick: () => setOpenDropdown(null) })
                      )}
                    </div>
                  ) : null}
                </div>
              );
            }
            return renderNavLink(item, "lc-nav-link", {
              "aria-current": mounted && active ? "page" : undefined,
            });
          })}
        </nav>

        {menuOpen ? (
          <>
            <div className="lc-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
            <div className="lc-menu-drawer" role="dialog" aria-modal="true" aria-label={str(h.menuLabel) || "Open menu"}>
              <div className="lc-menu-head">
                <span className="lc-menu-title">{str(h.menuLabel) || "Menu"}</span>
                <button
                  type="button"
                  className="lc-icon-btn"
                  aria-label={str(h.closeLabel) || "Close"}
                  onClick={() => {
                    setMenuOpen(false);
                    menuBtnRef.current?.focus();
                  }}
                >
                  <CloseIcon size={23} />
                </button>
              </div>
              <div className="lc-menu-body">
                {navPages.map((item) => {
                  const hasChildren = Array.isArray(item.children) && item.children.length > 0;
                  if (hasChildren) {
                    const expanded = openMobileGroup === item.title;
                    return (
                      <div key={item.title}>
                        <button
                          type="button"
                          className="lc-menu-group-btn"
                          aria-expanded={expanded}
                          onClick={() => setOpenMobileGroup(expanded ? null : item.title)}
                        >
                          <span>{item.title}</span>
                          <ChevronIcon size={19} />
                        </button>
                        {expanded ? (
                          <div className="lc-menu-sub">
                            {item.children!.map((child) =>
                              renderNavLink(child, undefined, { onClick: () => setMenuOpen(false) })
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  }
                  return renderNavLink(item, undefined, { onClick: () => setMenuOpen(false) });
                })}
                {showSearch ? (
                  <button
                    type="button"
                    className="lc-menu-group-btn"
                    onClick={() => {
                      setMenuOpen(false);
                      openSearch();
                    }}
                  >
                    {str(h.searchLabel) || "Search"}
                  </button>
                ) : null}
                {showAccount ? (
                  <Link href={accountHref} onClick={() => setMenuOpen(false)}>
                    {str(h.accountLabel) || "Account"}
                  </Link>
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </header>
    </EditorSectionMarker>
  );
}
