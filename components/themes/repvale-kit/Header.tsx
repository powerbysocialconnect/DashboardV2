"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, Pin, Search, ShoppingBag, UserRound } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { listSocialLinks } from "@/lib/social/links";
import { DesktopMenu, PhoneMenu } from "@/components/themes/shop-kit/Header";
import { editable, kitHref, list, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { SocialIcon } from "./icons";

/** Instagram, Facebook and Pinterest: only the accounts the website owner has added. */
export function useRepvaleSocial(pinterestLink: unknown): Array<{ platform: string; label: string; href: string }> {
  const { store } = useStorefront();
  const pinterest = str(pinterestLink).trim();
  return [
    ...listSocialLinks(store?.social_links),
    ...(/^https?:\/\//i.test(pinterest) ? [{ platform: "pinterest", label: "Pinterest", href: pinterest }] : []),
  ];
}

export function SocialRow({ links, className, label }: { links: Array<{ platform: string; label: string; href: string }>; className?: string; label?: string }) {
  if (links.length === 0) return null;
  return (
    <ul className={`rv-social ${className ?? ""}`} aria-label={label || undefined}>
      {links.map((l) => (
        <li key={l.platform}>
          <a href={l.href} target="_blank" rel="noopener noreferrer" className="kit-icon-button" aria-label={l.label}>
            {l.platform === "pinterest" ? <Pin aria-hidden="true" /> : <SocialIcon platform={l.platform} label={l.label} />}
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function RepvaleHeader() {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const { openCart, openSearch } = useUI();
  const { items } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sampleLogo = useKitDefault("header", "logoText");
  const social = useRepvaleSocial(h.pinterestLink);

  const typed = str(h.logoText).trim();
  const name = (typed && typed !== sampleLogo ? typed : str(store?.name)) || typed;
  const count = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const menuLabel = str(h.menuLabel) || "Menu";
  const closeLabel = str(h.closeLabel) || "Close";
  const searchLabel = str(h.searchLabel) || "Search";
  const bagLabel = str(h.bagLabel) || "Bag";
  const accountLabel = str(h.accountLabel);
  // There is no account page yet: the old "/orders" default may still be saved, and it is a 404.
  const accountHref = /^\/orders\/?$/.test(str(h.accountLink).trim()) ? "" : kitHref(h.accountLink, getStoreLink);
  const words = h.iconStyle === "text";
  const ctaHref = kitHref(h.ctaLink, getStoreLink);

  if (h.enabled === false) return null;

  const closeMenu = () => {
    setMenuOpen(false);
    menuButton.current?.focus();
  };

  const logo = (
    <Link href={getStoreLink("/")} className="kit-logo rv-logo" onClick={() => setMenuOpen(false)}>
      {store?.logo_url ? <img src={store.logo_url} alt={name} /> : <span {...editable(isPreview, "logoText")}>{name}</span>}
    </Link>
  );

  const bag = (
    <button
      type="button"
      className="kit-icon-button kit-bag"
      onClick={() => {
        setMenuOpen(false);
        openCart();
      }}
      aria-label={`${bagLabel} (${count})`}
    >
      {words ? <span>{bagLabel}</span> : <ShoppingBag aria-hidden="true" />}
      {count > 0 ? <span className="kit-count">{count}</span> : null}
    </button>
  );

  const search = (className: string) => (
    <button
      type="button"
      className={`kit-icon-button ${className}`}
      onClick={() => {
        setMenuOpen(false);
        openSearch();
      }}
      aria-label={searchLabel}
    >
      <span className="rv-search-word" {...editable(isPreview, "searchLabel")}>
        {searchLabel}
      </span>
      <Search aria-hidden="true" />
    </button>
  );

  const account =
    accountHref && accountLabel ? (
      <Link href={accountHref} className="kit-icon-button rv-account" aria-label={accountLabel} onClick={() => setMenuOpen(false)}>
        <UserRound aria-hidden="true" />
      </Link>
    ) : null;

  const wishlist = <WishlistLink display="icon" className="kit-icon-button rv-wishlist" />;

  return (
    <header className="kit-header rv-header" data-sticky={h.sticky !== false || undefined}>
      <div className="kit-bar rv-bar">
        {headerPages.length > 0 ? (
          <button
            ref={menuButton}
            type="button"
            className="kit-icon-button kit-menu-button rv-menu-button"
            aria-expanded={menuOpen}
            aria-label={menuLabel}
            onClick={(event) => {
              // The phone menu hangs from the top of the header, under whatever sits above it.
              const header = event.currentTarget.closest("header");
              header?.style.setProperty("--rv-menu-top", `${Math.max(0, header.getBoundingClientRect().top)}px`);
              setMenuOpen(true);
            }}
          >
            <Menu aria-hidden="true" />
          </button>
        ) : null}
        <DesktopMenu pages={headerPages} panels={list(h.menuPanels)} itemIcon={<ArrowRight aria-hidden="true" />} />
        {logo}
        <div className="kit-actions rv-actions">
          {ctaHref && str(h.ctaLabel) ? (
            <Link href={ctaHref} className="kit-text-link rv-header-cta">
              <span {...editable(isPreview, "ctaLabel")}>{str(h.ctaLabel)}</span>
            </Link>
          ) : null}
          <SocialRow links={social} className="rv-header-social" />
          {!isSiteMode ? (
            <>
              {account}
              {search("rv-search-small")}
              {wishlist}
              {bag}
              {search("rv-search-box")}
            </>
          ) : null}
        </div>
      </div>
      {menuOpen ? (
        <PhoneMenu
          pages={headerPages}
          title={menuLabel}
          closeLabel={closeLabel}
          onClose={closeMenu}
          openFirst
          itemIcon={<ArrowRight aria-hidden="true" />}
          brand={logo}
          tools={
            !isSiteMode ? (
              <div className="rv-drawer-tools">
                {search("rv-search-small")}
                {wishlist}
                {bag}
              </div>
            ) : null
          }
          footer={
            <>
              {accountHref && accountLabel ? (
                <Link href={accountHref} className="rv-drawer-account" onClick={() => setMenuOpen(false)}>
                  <span {...editable(isPreview, "accountLabel")}>{accountLabel}</span>
                </Link>
              ) : null}
              <div className="rv-drawer-icons">
                <SocialRow links={social} />
                {account}
                {!isSiteMode ? wishlist : null}
                {!isSiteMode ? bag : null}
              </div>
            </>
          }
        />
      ) : null}
    </header>
  );
}
