"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { StorefrontNavLink } from "@/components/themes/shared/StorefrontNavLink";
import { resolveNavPageLink, type NavPage } from "@/lib/menus/navPageHelpers";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { buildBuyerPagesUrl } from "@/lib/stores/routing";
import { field, Icon, OxLink, str, useSection } from "./parts";

const DEFAULT_NAME = "Onyx Row";

/** The owner's logo words; a store that never changed them shows its own name. */
export function useBrandName(typed: unknown): string {
  const { store, isPreview } = useStorefront();
  const own = str(typed).trim();
  if (isPreview || !store?.name) return own || DEFAULT_NAME;
  return own && own !== DEFAULT_NAME ? own : store.name;
}

export default function OnyxHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const { store, headerPages, footerPages, cartDrawerConfig, isPreview, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  const { openCart, openSearch } = useUI();
  const { items } = useCart();
  const header = useSection("header");
  const name = useBrandName(header.logoText);
  const [open, setOpen] = useState(false);
  const [shrunk, setShrunk] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [previewPage, setPreviewPage] = useState("");
  const count = mounted ? items.reduce((sum, item) => sum + (item.quantity || 1), 0) : 0;
  const sticky = header.sticky !== false;

  useEffect(() => setMounted(true), []);
  useEffect(() => setOpen(false), [pathname]);
  // Every preview page shares one address, so the page name is read from it.
  useEffect(() => {
    if (isPreview) setPreviewPage(new URLSearchParams(window.location.search).get("page") || "home");
  }, [isPreview, pathname]);
  useEffect(() => {
    if (!sticky) return;
    // Two thresholds, so the change of height cannot flip it back and forth.
    const onScroll = () => setShrunk((was) => (was ? window.scrollY > 4 : window.scrollY > 40));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [sticky]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const nav: NavPage[] = headerPages?.length
    ? headerPages
    : [
        { title: "Home", slug: "", href: "/" },
        { title: "Shop", slug: "shop", href: "/collections/all" },
        ...(isPreview || !isUnpublishedPageLink("/contact", settings?.publishedPageSlugs) ? [{ title: "Contact", slug: "contact", href: "/contact" }] : []),
      ];

  const openBag = () => {
    if (cartDrawerConfig?.cartType === "page") router.push(getStoreLink("/cart"));
    else openCart();
  };

  const current = (page: NavPage) => {
    if (!mounted) return undefined;
    const href = str(page.href);
    const shop = href.startsWith("/collections/all");
    const on = previewPage
      ? (href === "/" && previewPage === "home") || (shop && (previewPage === "collection" || previewPage === "product"))
      : resolveNavPageLink(page, getStoreLink).href === pathname ||
        (shop && Boolean(pathname?.startsWith(getStoreLink("/product/"))));
    return on ? ("page" as const) : undefined;
  };

  const menuLink = (page: NavPage, key: string, child = false) => {
    const link = resolveNavPageLink(page, getStoreLink);
    return link.external || link.openInNewTab ? (
      <a key={key} className={child ? "is-child" : undefined} href={link.href} target={link.openInNewTab ? "_blank" : undefined} rel="noopener noreferrer">
        {page.title}
      </a>
    ) : (
      <Link key={key} className={child ? "is-child" : undefined} href={link.href} onClick={() => setOpen(false)}>
        {page.title}
      </Link>
    );
  };

  const searchLabel = str(header.searchLabel, "Search");
  const menuLabel = str(header.menuLabel, "Menu");
  const showAccount = header.showAccount !== false;
  const accountLabel = str(header.accountLabel, "Account") || "Account";
  const accountLink = str(header.accountLink).trim();
  const account = (className: string | undefined, children: React.ReactNode) =>
    accountLink ? (
      <OxLink className={className} href={accountLink} aria-label={accountLabel}>{children}</OxLink>
    ) : (
      <a className={className} href={buildBuyerPagesUrl("/buying", mounted ? window.location.host : null)} aria-label={accountLabel}>{children}</a>
    );

  return (
    <header className={`ox-header${sticky ? " is-sticky" : ""}${sticky && shrunk ? " is-shrunk" : ""}`}>
      <div className="ox-header__row">
        <div className="ox-header__side">
          <button type="button" className="ox-icon ox-menu-toggle" aria-label={menuLabel} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <Icon name={open ? "close" : "menu"} />
          </button>
          {header.showSearch !== false ? (
            <button type="button" className="ox-icon ox-header__search" aria-label={searchLabel} onClick={openSearch}>
              <Icon name="search" />
            </button>
          ) : null}
        </div>
        <Link href={getStoreLink("/")} className="ox-logo" style={{ "--ox-letters": name.length } as React.CSSProperties} {...field(isPreview, "logoText")}>
          {store?.logo_url ? <img src={store.logo_url} alt={name} /> : name}
        </Link>
        <div className="ox-header__side ox-header__side--end">
          <WishlistLink display="icon" />
          {showAccount ? account("ox-icon ox-header__account", <Icon name="account" />) : null}
          <button type="button" className="ox-icon ox-bagbtn" aria-label={`${str(header.bagLabel, "Open bag")} (${count})`} onClick={openBag}>
            <Icon name="bag" />
            {count > 0 ? <span className="ox-count">{count}</span> : null}
          </button>
        </div>
      </div>
      <nav className="ox-nav" aria-label={menuLabel}>
        {nav.map((page, i) =>
          page.children?.length ? (
            <StorefrontNavLink key={page.id || i} page={page} allowDropdown />
          ) : (
            (() => {
              const link = resolveNavPageLink(page, getStoreLink);
              return link.external || link.openInNewTab ? (
                <a key={page.id || i} href={link.href} target={link.openInNewTab ? "_blank" : undefined} rel="noopener noreferrer">
                  {page.title}
                </a>
              ) : (
                <Link key={page.id || i} href={link.href} aria-current={current(page)}>
                  {page.title}
                </Link>
              );
            })()
          )
        )}
      </nav>
      {open ? (
        <div className="ox-menu">
          {nav.map((page, i) => (
            <React.Fragment key={page.id || i}>
              {menuLink(page, "top")}
              {page.children?.map((child, c) => menuLink(child, `child-${c}`, true))}
            </React.Fragment>
          ))}
          {header.showSearch !== false ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openSearch();
              }}
            >
              {searchLabel}
            </button>
          ) : null}
          {showAccount ? account(undefined, accountLabel) : null}
          {(footerPages ?? [])
            .filter((page) => !nav.some((n) => n.title === page.title))
            .map((page, i) => menuLink(page, `foot-${i}`))}
          <div onClick={() => setOpen(false)}>
            <WishlistLink display="text" />
          </div>
        </div>
      ) : null}
    </header>
  );
}
