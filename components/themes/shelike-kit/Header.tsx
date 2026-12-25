"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { MenuLink } from "@/components/themes/shop-kit/Header";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { editable, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import { usePageHref } from "./links";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { searchCategoryLinks } from "@/lib/storefront/searchItems";
import { Icon } from "./icons";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";

const childrenOf = (page: NavPage): NavPage[] => (Array.isArray(page.children) ? page.children : []);

/** The submenu list: the parent's own page joins it when no child leads there. */
function subPages(page: NavPage): NavPage[] {
  const subs = childrenOf(page);
  const own = page.href || (page.slug ? `/${page.slug}` : "");
  if (!own || subs.some((s) => (s.href || `/${s.slug}`) === own)) return subs;
  return [...subs, { ...page, children: undefined }];
}

export default function SheLikeHeader() {
  const h = useKitSection("header");
  const { store, headerPages: savedPages = [], categories, products, settings, isPreview, isSiteMode, wishlistEnabled } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = usePathname();
  const { openSearch } = useUI();
  const { items } = useCart();
  const wishlist = useWishlist(store?.id ?? null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openDd, setOpenDd] = useState<number | null>(null);
  const [mmTop, setMmTop] = useState(148);
  const [subOpen, setSubOpen] = useState<Record<number, boolean>>({});
  const root = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sampleLogo = useKitDefault("header", "logoText");

  const typed = str(h.logoText).trim();
  const name = (typed && typed !== sampleLogo ? typed : str(store?.name)) || typed;
  const bagCount = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const showWishlist = wishlistEnabled !== false && h.showWishlist !== false;
  const menuLabel = str(h.menuLabel) || "Menu";
  const closeLabel = str(h.closeLabel) || "Close";
  const searchLabel = str(h.searchLabel) || "Search";
  const searchHint = str(h.searchPlaceholder) || searchLabel;
  const bagLabel = str(h.bagLabel) || "Bag";
  const wishlistLabel = str(h.wishlistLabel) || "Wishlist";
  // Until the owner builds a menu in Dashboard > Menus, a default one: only links that lead somewhere.
  const published = settings?.publishedPageSlugs;
  const fallbackPages: NavPage[] = (() => {
    const label = (key: string, fallback: string) => str(h[key]).trim() || fallback;
    const cats = searchCategoryLinks(categories, products, (path) => path, 8);
    const pageIfPublished = (title: string, slug: string): NavPage[] => (!isPreview && isUnpublishedPageLink(`/${slug}`, published) ? [] : [{ title, slug, href: `/${slug}` }]);
    return [
      { title: label("navHomeLabel", "Home"), slug: "", href: "/" },
      { title: label("navShopLabel", "Shop all"), slug: "collections/all", href: "/collections/all" },
      ...(cats.length > 0 ? [{ title: label("navCollectionsLabel", "Collections"), slug: "", href: "", children: cats.map((c) => ({ title: c.name, slug: "", href: c.href })) } as NavPage] : []),
      ...pageIfPublished(label("navFaqLabel", "FAQ"), "faq"),
      ...pageIfPublished(label("navContactLabel", "Contact"), "contact"),
    ];
  })();
  const headerPages = savedPages.length > 0 ? savedPages : fallbackPages;
  const cartHref = getStoreLink("/cart");
  const wishlistHref = getStoreLink("/wishlist");

  const current = (page: NavPage) => {
    const { href, external } = resolveNavPageLink(page, getStoreLink);
    return !external && href === pathname ? ("page" as const) : undefined;
  };

  const closeAll = () => {
    setMenuOpen(false);
    setOpenDd(null);
  };

  useEffect(() => {
    setMenuOpen(false);
    setOpenDd(null);
  }, [pathname]);

  // The page behind the phone menu does not scroll; Escape closes either menu.
  useEffect(() => {
    if (!menuOpen) return;
    const top = Math.max(0, root.current?.getBoundingClientRect().bottom ?? 0);
    setMmTop(top);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen && openDd === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menuOpen) menuButton.current?.focus();
      closeAll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen, openDd]);

  const account = useShopperAccount(h);

  if (h.enabled === false) return null;

  const menuLabelFor = menuOpen ? closeLabel : menuLabel;

  return (
    <>
      <header className="hd" ref={root}>
        <div className="hd__row">
          <div className="hd__m">
            {headerPages.length > 0 ? (
              <button ref={menuButton} type="button" aria-expanded={menuOpen} aria-controls="sl-mm" aria-label={menuLabelFor} onClick={() => setMenuOpen((now) => !now)}>
                <Icon name={menuOpen ? "close" : "menu"} />
              </button>
            ) : null}
          </div>
          <Link href={getStoreLink("/")} className="wm" style={{ "--wmn": Math.max(6, String(name).length) } as React.CSSProperties} onClick={closeAll}>
            {store?.logo_url ? <img src={store.logo_url} alt={name} /> : <span {...editable(isPreview, "logoText")}>{name}</span>}
          </Link>
          <div className="hd__tools">
            {!isSiteMode ? (
              <button type="button" className="tool show-m" aria-label={searchLabel} onClick={() => { closeAll(); openSearch(); }}>
                <Icon name="search" />
              </button>
            ) : null}
            {showWishlist ? (
              <Link className="tool hide-m" href={wishlistHref} aria-label={`${wishlistLabel} (${wishlist.count})`}>
                <Icon name="heart" />
                <span className="tlb">{wishlistLabel}</span>
                <span className="cnt">{wishlist.count}</span>
              </Link>
            ) : null}
            {account ? (
              <a className={headerPages.length > 0 ? "tool hide-m" : "tool"} href={account.href} aria-label={account.label}>
                <Icon name="user" />
                <span className="tlb">{account.label}</span>
              </a>
            ) : null}
            {!isSiteMode ? (
              <Link className="tool" href={cartHref} aria-label={`${bagLabel}, ${bagCount}`} onClick={closeAll}>
                <Icon name="bag" />
                <span className="tlb">{bagLabel}</span>
                <span className="cnt">{bagCount}</span>
              </Link>
            ) : null}
          </div>
        </div>

        {!isSiteMode ? (
          <form className="hd__search" role="search" onSubmit={(e) => { e.preventDefault(); openSearch(); }}>
            <Icon name="search" />
            <label className="sr" htmlFor="sl-q">{searchLabel}</label>
            <input
              id="sl-q"
              type="search"
              placeholder={searchHint}
              autoComplete="off"
              aria-haspopup="dialog"
              onFocus={(e) => { closeAll(); e.currentTarget.blur(); openSearch(); }}
            />
          </form>
        ) : null}

        <nav className="hd__nav" aria-label={menuLabel}>
          {headerPages.map((page, index) =>
            childrenOf(page).length > 0 ? (
              <div
                key={`${page.title}-${index}`}
                className={`dd${openDd === index ? " open" : ""}`}
                onMouseLeave={() => setOpenDd((now) => (now === index ? null : now))}
              >
                <button type="button" aria-haspopup="true" aria-expanded={openDd === index} onClick={() => setOpenDd((now) => (now === index ? null : index))}>
                  {page.title}
                  <Icon name="down" />
                </button>
                <div className="dd__panel">
                  {subPages(page).map((sub, i) => (
                    <MenuLink key={`${sub.title}-${i}`} page={sub} onClick={closeAll} after={<Icon name="arrow" />} />
                  ))}
                </div>
              </div>
            ) : (
              <span key={`${page.title}-${index}`} style={{ display: "contents" }}>
                <NavItem page={page} current={current(page)} onClick={closeAll} />
              </span>
            )
          )}
        </nav>
      </header>

      <div className={`mm${menuOpen ? " open" : ""}`} id="sl-mm" style={{ "--mmTop": `${mmTop}px` } as React.CSSProperties}>
        <div className="mm__bg" onClick={closeAll} />
        <nav className="mm__panel" aria-label={menuLabel}>
          {headerPages.map((page, index) => {
            const subs = childrenOf(page).length > 0 ? subPages(page) : [];
            if (subs.length === 0) return <MenuLink key={`${page.title}-${index}`} page={page} onClick={closeAll} />;
            // The first submenu is open to start with, as in the design.
            const expanded = subOpen[index] ?? index === headerPages.findIndex((p) => childrenOf(p).length > 0);
            return (
              <React.Fragment key={`${page.title}-${index}`}>
                <button type="button" className="mm__acc" aria-expanded={expanded} onClick={() => setSubOpen((now) => ({ ...now, [index]: !expanded }))}>
                  {page.title}
                  <Icon name="down" />
                </button>
                <div className={`mm__sub${expanded ? " open" : ""}`}>
                  {subs.map((sub, i) => (
                    <MenuLink key={`${sub.title}-${i}`} page={sub} onClick={closeAll} />
                  ))}
                </div>
              </React.Fragment>
            );
          })}
          {showWishlist ? (
            <div className="mm__row">
              <Link href={wishlistHref} onClick={closeAll}>
                <Icon name="heart" />
                {wishlistLabel}
                <span className="cnt">{wishlist.count}</span>
              </Link>
            </div>
          ) : null}
          {account ? (
            <div className="mm__row">
              <a href={account.href} onClick={closeAll}>
                <Icon name="user" />
                <span {...editable(isPreview, "accountLabel")}>{account.label}</span>
              </a>
            </div>
          ) : null}
        </nav>
      </div>
    </>
  );
}

function NavItem({ page, current, onClick }: { page: NavPage; current?: "page"; onClick: () => void }) {
  const getStoreLink = useStoreLink();
  const { href, external, openInNewTab } = resolveNavPageLink(page, getStoreLink);
  const props = { "aria-current": current, onClick, ...(openInNewTab ? { target: "_blank", rel: "noopener noreferrer" } : {}) };
  return external || href.startsWith("#") ? (
    <a href={href} {...props}>{page.title}</a>
  ) : (
    <Link href={href} {...props}>{page.title}</Link>
  );
}
