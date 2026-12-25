"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { editable, kitHref, list, str, useKitDefault, useKitSection } from "./shared";

export function MenuLink({ page, className, onClick, after }: { page: NavPage; className?: string; onClick?: () => void; after?: React.ReactNode }) {
  const getStoreLink = useStoreLink();
  const { href, external, openInNewTab } = resolveNavPageLink(page, getStoreLink);
  const target = openInNewTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
  return external || href.startsWith("#") ? (
    <a href={href} className={className} onClick={onClick} {...target}>
      {page.title}
      {after}
    </a>
  ) : (
    <Link href={href} className={className} onClick={onClick} {...target}>
      {page.title}
      {after}
    </Link>
  );
}

const childrenOf = (page: NavPage): NavPage[] => (Array.isArray(page.children) ? page.children : []);

/** Desktop menu: a submenu opens on mouse over or with its arrow button; Escape closes it. */
export function DesktopMenu({ pages, panels, itemIcon }: { pages: NavPage[]; panels: Record<string, any>[]; itemIcon?: React.ReactNode }) {
  const [open, setOpen] = useState<{ index: number; byHover: boolean } | null>(null);
  const timer = useRef<number>(0);
  const getStoreLink = useStoreLink();
  const close = () => setOpen(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Escape and a tap elsewhere close the dropdown wherever the focus is (a hover moves none).
  const nav = useRef<HTMLElement>(null);
  const openIndex = open?.index ?? null;
  useEffect(() => {
    if (openIndex === null) return;
    const item = () => nav.current?.querySelector<HTMLElement>(`li[data-index="${openIndex}"]`);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const li = item();
      if (li?.contains(document.activeElement)) li.querySelector<HTMLButtonElement>("button[aria-controls]")?.focus();
      close();
    };
    const onPointer = (e: PointerEvent) => {
      if (!item()?.contains(e.target as Node)) close();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [openIndex]);

  return (
    <nav ref={nav} className="kit-nav" aria-label="Main">
      <ul>
        {pages.map((page, index) => {
          const subs = childrenOf(page);
          if (subs.length === 0) {
            return (
              <li key={`${page.title}-${index}`}>
                <MenuLink page={page} className="kit-nav-link" />
              </li>
            );
          }
          const isOpen = open?.index === index;
          const panel = panels.find((p) => str(p.menu).trim().toLowerCase() === page.title.trim().toLowerCase());
          const panelLink = panel ? kitHref(panel.link, getStoreLink) : "";
          const id = `kit-submenu-${index}`;
          return (
            <li
              key={`${page.title}-${index}`}
              data-open={isOpen || undefined}
              data-index={index}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                window.clearTimeout(timer.current);
                setOpen((now) => (now?.index === index ? now : { index, byHover: true }));
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "mouse") return;
                timer.current = window.setTimeout(close, 120);
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) close();
              }}
            >
              <MenuLink page={page} className="kit-nav-link" onClick={close} />
              <button
                type="button"
                className="kit-nav-toggle"
                aria-expanded={isOpen}
                aria-controls={id}
                aria-label={page.title}
                onClick={() =>
                  setOpen((now) => (now?.index === index && !now.byHover ? null : { index, byHover: false }))
                }
              >
                <ChevronDown aria-hidden="true" />
              </button>
              <div className="kit-panel" id={id} hidden={!isOpen}>
                <div className="kit-panel-inner">
                  <ul className="kit-panel-links">
                    {subs.map((sub, i) => (
                      <li key={`${sub.title}-${i}`}>
                        <MenuLink page={sub} onClick={close} after={itemIcon} />
                        {childrenOf(sub).length > 0 ? (
                          <ul>
                            {childrenOf(sub).map((leaf, j) => (
                              <li key={`${leaf.title}-${j}`}>
                                <MenuLink page={leaf} onClick={close} />
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {panel && (str(panel.image) || str(panel.heading) || str(panel.text)) ? (
                    <div className="kit-panel-feature">
                      {str(panel.image) ? <img src={str(panel.image)} alt={str(panel.imageAlt)} loading="lazy" /> : null}
                      <div>
                        {str(panel.heading) ? <p className="kit-panel-heading">{str(panel.heading)}</p> : null}
                        {str(panel.text) ? <p>{str(panel.text)}</p> : null}
                        {panelLink && str(panel.linkLabel) ? (
                          <Link href={panelLink} className="kit-text-link" onClick={close}>
                            {str(panel.linkLabel)}
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Phone menu: a slide-in list where a tap on the arrow opens the submenu. */
export function PhoneMenu({
  pages,
  closeLabel,
  title,
  onClose,
  brand,
  tools,
  footer,
  itemIcon,
  openFirst,
}: {
  pages: NavPage[];
  closeLabel: string;
  title: string;
  onClose: () => void;
  /** Shown in the top row instead of the title word, after the close button. */
  brand?: React.ReactNode;
  /** Buttons at the end of the top row. */
  tools?: React.ReactNode;
  /** Extra links under the menu. */
  footer?: React.ReactNode;
  itemIcon?: React.ReactNode;
  /** Start with the first submenu open. */
  openFirst?: boolean;
}) {
  const [expanded, setExpanded] = useState<number | null>(() => {
    const first = openFirst ? pages.findIndex((page) => childrenOf(page).length > 0) : -1;
    return first < 0 ? null : first;
  });
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Escape closes, and Tab stays inside the drawer while it is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onCloseRef.current();
      if (e.key !== "Tab" || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")).filter(
        (el) => el.getClientRects().length > 0
      );
      if (items.length === 0) return;
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : at === -1 || at === items.length - 1 ? 0 : at + 1;
      e.preventDefault();
      items[next].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <div
      className="kit-drawer"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kit-drawer-panel" ref={panelRef}>
        <div className="kit-drawer-top">
          {brand ? null : <span className="kit-eyebrow">{title}</span>}
          <button ref={closeRef} type="button" className="kit-icon-button" onClick={onClose} aria-label={closeLabel}>
            <X aria-hidden="true" />
          </button>
          {brand}
          {tools}
        </div>
        <ul>
          {pages.map((page, index) => {
            const subs = childrenOf(page);
            const isOpen = expanded === index;
            const id = `kit-phone-submenu-${index}`;
            return (
              <li key={`${page.title}-${index}`}>
                <div className="kit-drawer-row">
                  <MenuLink page={page} onClick={onClose} />
                  {subs.length > 0 ? (
                    <button
                      type="button"
                      className="kit-icon-button"
                      aria-expanded={isOpen}
                      aria-controls={id}
                      aria-label={page.title}
                      onClick={() => setExpanded(isOpen ? null : index)}
                    >
                      <ChevronDown aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                {subs.length > 0 ? (
                  <ul id={id} hidden={!isOpen} className="kit-drawer-sub">
                    {subs.flatMap((sub, i) => [
                      <li key={`${sub.title}-${i}`}>
                        <MenuLink page={sub} onClick={onClose} after={itemIcon} />
                      </li>,
                      ...childrenOf(sub).map((leaf, j) => (
                        <li key={`${leaf.title}-${i}-${j}`} className="kit-drawer-leaf">
                          <MenuLink page={leaf} onClick={onClose} />
                        </li>
                      )),
                    ])}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
        {footer}
      </div>
    </div>
  );
}

export default function ShopKitHeader({ cartIcon }: { cartIcon?: React.ReactNode } = {}) {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const { openCart, openSearch } = useUI();
  const { items } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sampleLogo = useKitDefault("header", "logoText");

  const typed = str(h.logoText).trim();
  const name = (typed && typed !== sampleLogo ? typed : str(store?.name)) || typed;
  const count = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const words = h.iconStyle === "text";
  const menuLabel = str(h.menuLabel) || "Menu";
  const searchLabel = str(h.searchLabel) || "Search";
  const bagLabel = str(h.bagLabel) || "Bag";
  const ctaHref = kitHref(h.ctaLink, getStoreLink);
  const cta = buttonColourProps(h, "ctaLabel", "main", { bg: "var(--pc-accent)", fg: "var(--pc-accent-text)" });

  const account = useShopperAccount(h);

  if (h.enabled === false) return null;

  return (
    <header className="kit-header" data-sticky={h.sticky !== false || undefined}>
      <div className="kit-bar">
        {headerPages.length > 0 ? (
          <button
            ref={menuButton}
            type="button"
            className="kit-icon-button kit-menu-button"
            aria-expanded={menuOpen}
            aria-label={menuLabel}
            onClick={() => setMenuOpen(true)}
          >
            <Menu aria-hidden="true" />
          </button>
        ) : null}
        <Link href={getStoreLink("/")} className="kit-logo">
          {store?.logo_url ? <img src={store.logo_url} alt={name} /> : <span {...editable(isPreview, "logoText")}>{name}</span>}
        </Link>
        <DesktopMenu pages={headerPages} panels={list(h.menuPanels)} />
        <div className="kit-actions">
          {!isSiteMode ? (
            <>
              <button type="button" className="kit-icon-button" onClick={openSearch} aria-label={searchLabel}>
                {words ? <span>{searchLabel}</span> : <Search aria-hidden="true" />}
              </button>
              {account ? (
                <a href={account.href} className="kit-icon-button kit-account" data-no-menu={headerPages.length === 0 || undefined} aria-label={account.label}>
                  {words ? <span>{account.label}</span> : <UserRound aria-hidden="true" />}
                </a>
              ) : null}
              <button type="button" className="kit-icon-button kit-bag" onClick={openCart} aria-label={`${bagLabel} (${count})`}>
                {words ? <span>{bagLabel}</span> : cartIcon ?? <ShoppingBag aria-hidden="true" />}
                {count > 0 ? <span className="kit-count">{count}</span> : null}
              </button>
            </>
          ) : null}
          {ctaHref && str(h.ctaLabel) ? (
            <Link href={ctaHref} className={`kit-pill kit-header-cta ${cta.className}`} style={cta.style}>
              <span {...editable(isPreview, "ctaLabel")}>{str(h.ctaLabel)}</span>
            </Link>
          ) : null}
        </div>
      </div>
      {menuOpen ? (
        <PhoneMenu
          pages={headerPages}
          title={menuLabel}
          closeLabel={str(h.closeLabel) || "Close"}
          onClose={() => {
            setMenuOpen(false);
            menuButton.current?.focus();
          }}
          footer={
            account ? (
              <a href={account.href} className="kit-drawer-account" onClick={() => setMenuOpen(false)}>
                <span {...editable(isPreview, "accountLabel")}>{account.label}</span>
              </a>
            ) : null
          }
        />
      ) : null}
    </header>
  );
}
