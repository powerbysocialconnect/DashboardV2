"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, Search, ShoppingBag, UserRound } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { listSocialLinks, type SocialPlatform } from "@/lib/social/links";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { DesktopMenu, PhoneMenu } from "@/components/themes/shop-kit/Header";
import { editable, kitHref, list, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";

/** Instagram, Facebook and the rest: only the accounts the website owner has added. */
export function usePegSocial(): Array<{ platform: SocialPlatform; label: string; href: string }> {
  const { store } = useStorefront();
  return listSocialLinks(store?.social_links);
}

export function SocialRow({ links, className, label }: { links: Array<{ platform: SocialPlatform; label: string; href: string }>; className?: string; label?: string }) {
  if (links.length === 0) return null;
  return (
    <ul className={`pg-social ${className ?? ""}`} aria-label={label || undefined}>
      {links.map((l) => (
        <li key={l.platform}>
          <a {...socialLinkProps(l.platform, l.label, l.href)} className="kit-icon-button">
            <SocialIcon platform={l.platform} />
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function PegHeader() {
  const h = useKitSection("header");
  const { store, headerPages = [], isPreview, isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  const { openCart, openSearch } = useUI();
  const { items } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sampleLogo = useKitDefault("header", "logoText");
  const social = usePegSocial();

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
    <Link href={getStoreLink("/")} className="kit-logo pg-logo" onClick={() => setMenuOpen(false)}>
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
      <Search aria-hidden="true" />
    </button>
  );

  // Shows nothing when the wishlist is switched off, and never on a website.
  const wishlist = <WishlistLink className="kit-icon-button pg-wishlist" />;

  const account =
    accountHref && accountLabel ? (
      <Link href={accountHref} className="kit-icon-button pg-account" aria-label={accountLabel} onClick={() => setMenuOpen(false)}>
        <UserRound aria-hidden="true" />
      </Link>
    ) : null;

  return (
    <header className="kit-header pg-header" data-sticky={h.sticky !== false || undefined}>
      <div className="kit-bar pg-bar">
        <DesktopMenu pages={headerPages} panels={list(h.menuPanels)} itemIcon={<ArrowRight aria-hidden="true" />} />
        {logo}
        <div className="kit-actions pg-actions">
          {ctaHref && str(h.ctaLabel) ? (
            <Link href={ctaHref} className="kit-text-link pg-header-cta">
              <span {...editable(isPreview, "ctaLabel")}>{str(h.ctaLabel)}</span>
            </Link>
          ) : null}
          {!isSiteMode ? (
            <>
              {account}
              {search("pg-search-small")}
              {wishlist}
              {bag}
            </>
          ) : null}
        </div>
        {headerPages.length > 0 ? (
          <button
            ref={menuButton}
            type="button"
            className="kit-icon-button kit-menu-button pg-menu-button"
            aria-expanded={menuOpen}
            aria-label={menuLabel}
            onClick={(event) => {
              // The phone menu hangs from the top of the header, under whatever sits above it.
              const header = event.currentTarget.closest("header");
              header?.style.setProperty("--pg-menu-top", `${Math.max(0, header.getBoundingClientRect().top)}px`);
              setMenuOpen(true);
            }}
          >
            <Menu aria-hidden="true" />
          </button>
        ) : null}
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
              <div className="pg-drawer-tools">
                {search("pg-search-small")}
                <span className="pg-drawer-wishlist" onClick={() => setMenuOpen(false)}>{wishlist}</span>
                {bag}
              </div>
            ) : null
          }
          footer={
            <>
              {accountHref && accountLabel ? (
                <Link href={accountHref} className="pg-drawer-account" onClick={() => setMenuOpen(false)}>
                  <span {...editable(isPreview, "accountLabel")}>{accountLabel}</span>
                </Link>
              ) : null}
              <div className="pg-drawer-icons">
                <SocialRow links={social} />
                {account}
                {!isSiteMode ? bag : null}
              </div>
            </>
          }
        />
      ) : null}
    </header>
  );
}
