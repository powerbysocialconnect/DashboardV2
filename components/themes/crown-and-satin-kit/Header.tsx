"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useHere } from "./useHere";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { WishlistLink } from "@/components/themes/shared/Wishlist";
import { useShopperAccount } from "@/components/themes/shared/useShopperAccount";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { listSocialLinks } from "@/lib/social/links";
import { MenuLink } from "@/components/themes/shop-kit/Header";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { editable, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { AccountIcon, Arrow, BagIcon, Chevron, CloseIcon, HeartIcon, MenuIcon, Next, Prev, SearchIcon } from "./icons";
import { usePageHref, useStoreName, wordmarkFor } from "./shared";
import AddedPanel from "./AddedPanel";

const childrenOf = (page: NavPage): NavPage[] => (Array.isArray(page.children) ? page.children : []);

/** Messages above the header that take turns, with arrows. */
function Announcement() {
  const bar = useKitSection("announcement_bar");
  const { isPreview } = useStorefront();
  const pageHref = usePageHref();
  const messages = list(bar.messages).filter((m) => str(m.text).trim());
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = messages.length;

  useEffect(() => {
    if (bar.rotate === false || paused || total < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % total), Math.max(3, Number(bar.seconds) || 5) * 1000);
    return () => clearInterval(timer);
  }, [bar.rotate, bar.seconds, paused, total]);

  if (bar.enabled === false || !total) return null;
  const message = messages[index % total];
  const href = pageHref(message.link);
  const arrows = bar.showArrows !== false && total > 1;
  const style = { background: str(bar.sectionStyle?.backgroundColor) || undefined, color: str(bar.sectionStyle?.textColor) || undefined };
  return (
    <div
      className="cs-announce"
      data-pc-announcement-bar="true"
      data-editor-section={isPreview ? "announcement_bar" : undefined}
      style={style}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {arrows ? (
        <button type="button" className="cs-announce-prev" aria-label={str(bar.previousLabel) || undefined} onClick={() => setIndex((i) => (i - 1 + total) % total)}>
          <Prev stroke={1} />
        </button>
      ) : null}
      {href ? <Link href={href}>{str(message.text)}</Link> : <span>{str(message.text)}</span>}
      {arrows ? (
        <button type="button" className="cs-announce-next" aria-label={str(bar.nextLabel) || undefined} onClick={() => setIndex((i) => (i + 1) % total)}>
          <Next stroke={1} />
        </button>
      ) : null}
    </div>
  );
}

export default function CrownHeader() {
  const h = useKitSection("header");
  const { store, headerPages: savedPages = [], categories, settings, isPreview, isSiteMode, wishlistEnabled } = useStorefront();
  const getStoreLink = useStoreLink();
  const pathname = useHere();
  const { openSearch, isSearchOpen } = useUI();
  const { items } = useCart();
  const wishlist = useWishlist(store?.id ?? null);
  const account = useShopperAccount(h);
  const name = useStoreName();
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState("");

  const count = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const showWishlist = wishlistEnabled !== false && h.showWishlist !== false && !isSiteMode;
  const label = (key: string, fallback: string) => str(h[key]).trim() || fallback;
  const logo = str(h.logoImage).trim() || str(store?.logo_url) || wordmarkFor(name);

  // Until the owner builds a menu in Dashboard > Menus, the design's own, led by the store's categories.
  const page = (key: string, fallback: string, href: string): NavPage => ({ title: h[key] === undefined ? fallback : str(h[key]).trim(), slug: "", href });
  const fallbackPages: NavPage[] = [
    page("navHomeLabel", "Home", "/"),
    {
      ...page("navShopLabel", "Shop", "/collections/all"),
      children: [
        page("navAllLabel", "Shop All", "/collections/all"),
        ...(categories ?? []).slice(0, 6).map((c: any) => ({ title: c.name, slug: "", href: `/collections/${c.slug || c.id}` })),
      ],
    },
    page("navFaqLabel", "FAQs", "/faq"),
    page("navAboutLabel", "About", "/about"),
    page("navBlogLabel", "Blog", "/blog"),
    page("navContactLabel", "Contact", "/contact"),
  ];
  // A plan without the blog has no blog to lead to.
  const blogOn = (settings as { blogOnPlan?: boolean } | undefined)?.blogOnPlan ?? Boolean(isPreview);
  const leads = (item: NavPage) => Boolean(str(item.title).trim()) && (blogOn || !/^\/?blog(\/|$)/i.test(str(item.href || item.slug)));
  const pages = (savedPages.length > 0 ? savedPages : fallbackPages)
    .filter(leads)
    .map((item) => (childrenOf(item).length ? { ...item, children: childrenOf(item).filter(leads) } : item));
  const social = listSocialLinks(store?.social_links);

  useEffect(() => {
    setMenu(false);
    setOpen("");
  }, [pathname]);

  useEffect(() => {
    if (!menu && !open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(false);
      setOpen("");
    };
    const onDown = (event: PointerEvent) => {
      if (!(event.target as Element).closest?.(".cs-has-sub")) setOpen((now) => (menu ? now : ""));
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [menu, open]);

  useEffect(() => {
    if (!menu) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, [menu]);

  const close = () => {
    setMenu(false);
    setOpen("");
  };
  const here = (href?: string) => (href && getStoreLink(href) === pathname ? " is-active" : "");

  if (h.enabled === false) return <><Announcement /><AddedPanel /></>;

  return (
    <>
      <Announcement />
      <header className={`cs-header${menu ? " is-menu" : ""}`}>
        <div className="cs-header-top">
          <div className="cs-header-left">
            <button type="button" className="cs-icon cs-menu-btn" aria-expanded={menu} aria-controls="cs-phone-menu" aria-label={menu ? label("closeLabel", "Close menu") : label("menuLabel", "Open menu")} onClick={() => setMenu(!menu)}>
              {menu ? <CloseIcon /> : <MenuIcon />}
            </button>
            {!isSiteMode ? (
              <button type="button" className="cs-icon cs-search-desktop" aria-label={label("searchLabel", "Search")} aria-expanded={isSearchOpen} onClick={() => { close(); openSearch(); }}>
                <SearchIcon />
              </button>
            ) : null}
          </div>
          <Link className="cs-logo" href={getStoreLink("/")} onClick={close}>
            {logo ? <img src={logo} alt={name} /> : <span {...editable(isPreview, "logoText")}>{name}</span>}
          </Link>
          <div className="cs-header-right">
            {!isSiteMode ? (
              <button type="button" className="cs-icon cs-search-phone" aria-label={label("searchLabel", "Search")} aria-expanded={isSearchOpen} onClick={() => { close(); openSearch(); }}>
                <SearchIcon />
              </button>
            ) : null}
            {showWishlist ? <WishlistLink className="cs-icon" countClassName="cs-badge" icon={<HeartIcon />} onClick={close} /> : null}
            {account ? (
              <a className="cs-icon cs-desktop-only" href={account.href} aria-label={label("accountAria", account.label)}>
                <AccountIcon />
              </a>
            ) : null}
            {!isSiteMode ? (
              <Link className="cs-icon" href={getStoreLink("/cart")} aria-label={`${label("bagLabel", "Bag")}, ${count}`} onClick={close}>
                <BagIcon full={count > 0} />
                {count > 0 ? <span className="cs-badge">{count}</span> : null}
              </Link>
            ) : null}
          </div>
        </div>

        <nav className="cs-nav" aria-label={label("menuLabel", "Menu")}>
          {pages.map((item, index) => {
            const key = `${item.title}-${index}`;
            const subs = childrenOf(item);
            if (!subs.length) return <MenuLink key={key} page={item} className={`cs-nav-link${here(item.href)}`} onClick={close} />;
            const expanded = open === key;
            return (
              <div key={key} className="cs-has-sub">
                <button type="button" className="cs-nav-link" aria-expanded={expanded} onClick={() => setOpen(expanded ? "" : key)}>
                  {item.title}
                  <Chevron className="cs-chev" />
                </button>
                <div className="cs-dropdown" hidden={!expanded}>
                  {subs.map((sub, i) => (
                    <MenuLink key={`${sub.title}-${i}`} page={sub} onClick={close} />
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        <div id="cs-phone-menu" className="cs-phone-menu" hidden={!menu}>
          <nav aria-label={label("menuLabel", "Menu")}>
            {pages.map((item, index) => {
              const key = `${item.title}-${index}`;
              const subs = childrenOf(item);
              if (!subs.length) return <MenuLink key={key} page={item} className={`cs-phone-link${here(item.href)}`} onClick={close} />;
              const expanded = open === key;
              return (
                <React.Fragment key={key}>
                  <button type="button" className="cs-phone-link" aria-expanded={expanded} onClick={() => setOpen(expanded ? "" : key)}>
                    {item.title}
                    <Arrow />
                  </button>
                  <div className="cs-phone-sub" hidden={!expanded}>
                    {subs.map((sub, i) => (
                      <MenuLink key={`${sub.title}-${i}`} page={sub} onClick={close} />
                    ))}
                  </div>
                </React.Fragment>
              );
            })}
          </nav>
          <div className="cs-phone-foot">
            {account ? (
              <a href={account.href} aria-label={label("loginLabel", account.label)}>
                <AccountIcon />
                {h.loginLabel === undefined ? account.label : str(h.loginLabel)}
              </a>
            ) : null}
            {showWishlist ? (
              <Link href={getStoreLink("/wishlist")} aria-label={`${label("wishlistLabel", "Wishlist")} (${wishlist.count})`} onClick={close}>
                <HeartIcon />
                {str(h.wishlistLabel)} ({wishlist.count})
              </Link>
            ) : null}
            {social.length ? (
              <div className="cs-social">
                {social.map(({ platform, label: network, href }) => (
                  <a key={platform} {...socialLinkProps(platform, network, href)}>
                    <SocialIcon platform={platform} />
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </header>
      <AddedPanel />
    </>
  );
}
