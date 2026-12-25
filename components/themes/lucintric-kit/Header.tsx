"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ChevronDown, Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { MenuLink } from "@/components/themes/shop-kit/Header";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { usePageHref } from "./links";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { editable, list, str, useKitDefault, useKitSection, type KitSection } from "@/components/themes/shop-kit/shared";

const childrenOf = (page: NavPage): NavPage[] => (Array.isArray(page.children) ? page.children : []);

/** The submenu's own list: the parent's page is added when no child leads there. */
function subPages(page: NavPage): NavPage[] {
  const subs = childrenOf(page);
  const own = page.href || (page.slug ? `/${page.slug}` : "");
  if (!own || subs.some((s) => (s.href || `/${s.slug}`) === own)) return subs;
  return [...subs, { ...page, children: undefined }];
}

/** The two short messages and the contact link above the header. */
export function Announcement({ inBag = false }: { inBag?: boolean }) {
  const s = useKitSection("announcement_bar");
  const { isPreview: preview } = useStorefront();
  // Inside the bag the words are a copy: the editor selects them from the top of the page.
  const isPreview = preview && !inBag;
  const pageHref = usePageHref();
  if (!s.type || s.enabled === false) return null;
  const first = str(s.message).trim();
  const second = str(s.secondMessage).trim();
  const label = str(s.linkLabel).trim();
  const href = pageHref(s.linkUrl);
  if (!first && !second && !(label && href)) return null;
  return (
    <div className="lc-announce" data-editor-section={isPreview ? "announcement_bar" : undefined}>
      {first ? <span {...editable(isPreview, "message")}>{first}</span> : null}
      {second ? (
        <span className="lc-announce-second" {...editable(isPreview, "secondMessage")}>
          {second}
        </span>
      ) : null}
      {label && href ? (
        <Link href={href}>
          <span {...editable(isPreview, "linkLabel")}>{label}</span>
        </Link>
      ) : null}
    </div>
  );
}

/** The picture beside a submenu, chosen in the header settings by the menu's name. */
function Feature({ panel, onClick }: { panel: KitSection; onClick: () => void }) {
  const pageHref = usePageHref();
  const image = str(panel.image);
  const href = pageHref(panel.link);
  const label = str(panel.linkLabel);
  if (!image) return null;
  const inner = (
    <>
      <img src={image} alt={str(panel.imageAlt)} loading="lazy" />
      {href && label ? (
        <span>
          {label} <ArrowUpRight aria-hidden="true" />
        </span>
      ) : null}
    </>
  );
  return href && label ? (
    <Link href={href} className="lc-feature" onClick={onClick}>
      {inner}
    </Link>
  ) : (
    <div className="lc-feature">{inner}</div>
  );
}

export default function LucintricHeader() {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = usePathname();
  const { openCart, openSearch } = useUI();
  const { items } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [panel, setPanel] = useState<number | null>(null);
  const [subClosed, setSubClosed] = useState<Record<number, boolean>>({});
  const root = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sampleLogo = useKitDefault("header", "logoText");

  const typed = str(h.logoText).trim();
  const name = (typed && typed !== sampleLogo ? typed : str(store?.name)) || typed;
  const count = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const menuLabel = str(h.menuLabel) || "Menu";
  const closeLabel = str(h.closeLabel) || "Close";
  const searchLabel = str(h.searchLabel) || "Search";
  const bagLabel = str(h.bagLabel) || "Bag";
  const panels = list(h.menuPanels);
  const panelFor = (page: NavPage) => panels.find((p) => str(p.menu).trim().toLowerCase() === page.title.trim().toLowerCase());
  const current = (page: NavPage) => {
    const { href, external } = resolveNavPageLink(page, getStoreLink);
    return !external && href === pathname ? ("page" as const) : undefined;
  };

  const isHome = (page: NavPage) => resolveNavPageLink(page, getStoreLink).href.replace(/\/$/, "") === getStoreLink("/").replace(/\/$/, "");

  const closeAll = () => {
    setMenuOpen(false);
    setPanel(null);
  };

  useEffect(() => {
    setMenuOpen(false);
    setPanel(null);
  }, [pathname]);

  // Escape closes the open menu and gives its button the focus back; a tap elsewhere closes it too.
  useEffect(() => {
    if (!menuOpen && panel === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menuOpen) menuButton.current?.focus();
      else root.current?.querySelector<HTMLButtonElement>(`[data-toggle="${panel}"]`)?.focus();
      setMenuOpen(false);
      setPanel(null);
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        setMenuOpen(false);
        setPanel(null);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen, panel]);

  // Tab runs Shop, then its submenu, then the next menu word, although the submenu sits after the menu row.
  const onTab = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab" || panel === null || !root.current) return;
    const stops = (selector: string) => Array.from(root.current!.querySelectorAll<HTMLElement>(selector));
    const toggle = root.current.querySelector<HTMLElement>(`[data-toggle="${panel}"]`);
    const inside = stops("#lc-panel a[href], #lc-panel button");
    const row = stops(".lc-nav a[href], .lc-nav button");
    const next = toggle ? row[row.indexOf(toggle) + 1] : undefined;
    const first = inside[0];
    const last = inside[inside.length - 1];
    if (!toggle || !first) return;
    const at = event.target as HTMLElement;
    const to = event.shiftKey ? (at === first ? toggle : undefined) : at === toggle ? first : at === last ? next : undefined;
    if (!to) return;
    event.preventDefault();
    to.focus();
  };

  // Moving on to another menu word closes the submenu, so Tab does not run through it a second time.
  const onFocus = (event: React.FocusEvent<HTMLElement>) => {
    const at = event.target as HTMLElement;
    if (panel !== null && at.closest(".lc-nav") && at.getAttribute("data-toggle") !== String(panel)) setPanel(null);
  };

  // An open menu closes once the focus moves to something outside the header.
  const onBlur = (event: React.FocusEvent<HTMLElement>) => {
    const to = event.relatedTarget as Node | null;
    if (to && !event.currentTarget.contains(to)) closeAll();
  };

  const account = useShopperAccount(h);

  if (h.enabled === false) return <Announcement />;

  const open = panel === null ? null : headerPages[panel];
  const subList = (page: NavPage) => (
    <ul className="lc-categories">
      {subPages(page).map((sub, i) => (
        <li key={`${sub.title}-${i}`}>
          <MenuLink page={sub} onClick={closeAll} after={<ArrowUpRight aria-hidden="true" />} />
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <Announcement />
      <header className="lc-header" ref={root} data-sticky={h.sticky !== false || undefined} onKeyDown={onTab} onFocus={onFocus} onBlur={onBlur}>
        <div className="lc-masthead">
          <div className="lc-tools">
            {headerPages.length > 0 ? (
              <button
                ref={menuButton}
                type="button"
                className="lc-icon lc-menu-button"
                aria-expanded={menuOpen}
                aria-label={menuOpen ? closeLabel : menuLabel}
                onClick={() => setMenuOpen((now) => !now)}
              >
                {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
              </button>
            ) : null}
            {!isSiteMode ? (
              <button
                type="button"
                className="lc-icon"
                aria-label={searchLabel}
                onClick={() => {
                  closeAll();
                  openSearch();
                }}
              >
                <Search aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <Link href={getStoreLink("/")} className="lc-wordmark" onClick={closeAll}>
            {store?.logo_url ? <img src={store.logo_url} alt={name} /> : <span {...editable(isPreview, "logoText")}>{name}</span>}
          </Link>
          <div className="lc-actions">
            {account ? (
              <a href={account.href} className="lc-icon lc-account" aria-label={account.label}>
                <UserRound aria-hidden="true" />
              </a>
            ) : null}
            {!isSiteMode ? (
              <button
                type="button"
                className="lc-icon lc-bag"
                aria-label={`${bagLabel} (${count})`}
                onClick={() => {
                  closeAll();
                  openCart();
                }}
              >
                <ShoppingBag aria-hidden="true" />
                <span aria-hidden="true">{count}</span>
              </button>
            ) : null}
          </div>
        </div>

        <nav className="lc-nav" aria-label={menuLabel}>
          {headerPages.map((page, index) =>
            childrenOf(page).length > 0 ? (
              <button
                key={`${page.title}-${index}`}
                type="button"
                data-toggle={index}
                aria-expanded={panel === index}
                aria-controls="lc-panel"
                onClick={() => setPanel((now) => (now === index ? null : index))}
              >
                {page.title} <ChevronDown aria-hidden="true" />
              </button>
            ) : (
              <span key={`${page.title}-${index}`} className="lc-nav-item" data-current={current(page)} data-home={isHome(page) || undefined}>
                <MenuLink page={page} onClick={closeAll} />
              </span>
            )
          )}
        </nav>

        {open ? (
          <div className="lc-mega" id="lc-panel" data-plain={!str(panelFor(open)?.image) || undefined}>
            {subList(open)}
            <Feature panel={panelFor(open) ?? {}} onClick={closeAll} />
          </div>
        ) : null}

        {menuOpen ? (
          <nav className="lc-phone-menu" aria-label={menuLabel}>
            {headerPages.map((page, index) => {
              if (childrenOf(page).length === 0) return <MenuLink key={`${page.title}-${index}`} page={page} className="lc-phone-row" onClick={closeAll} />;
              const expanded = !subClosed[index];
              const id = `lc-phone-sub-${index}`;
              return (
                <React.Fragment key={`${page.title}-${index}`}>
                  <button
                    type="button"
                    className="lc-phone-row"
                    aria-expanded={expanded}
                    aria-controls={id}
                    onClick={() => setSubClosed((now) => ({ ...now, [index]: expanded }))}
                  >
                    {page.title} <ChevronDown aria-hidden="true" />
                  </button>
                  <div className="lc-phone-sub" id={id} hidden={!expanded}>
                    {subList(page)}
                    <Feature panel={panelFor(page) ?? {}} onClick={closeAll} />
                  </div>
                </React.Fragment>
              );
            })}
          </nav>
        ) : null}
      </header>
    </>
  );
}
