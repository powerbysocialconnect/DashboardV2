"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Pill } from "./parts";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { PAGE_PATHS, usePortfolio, type MenuKey, type PageKey } from "./usePortfolio";
import { followMenuLinks, ownerHeaderLinks } from "./menu";
import theme from "./definition";

const MENU: Array<[MenuKey, string]> = [
  ["home", "navHome"],
  ["about", "navAbout"],
  ["services", "navServices"],
  ["work", "navWork"],
  ["contact", "navContact"],
];

export function useMenu() {
  const { content, hasPage, link } = usePortfolio();
  const s = content.header;
  const labels: Record<string, string> = {
    navHome: s.navHome,
    navAbout: s.navAbout,
    navServices: s.navServices,
    navWork: s.navWork,
    navContact: s.navContact,
  };
  return MENU.filter(([key]) => hasPage(key)).map(([key, field]) => ({
    key,
    label: labels[field],
    href: link(PAGE_PATHS[key]),
  }));
}

export default function PortfolioHeader({
  page,
  open,
  setOpen,
}: {
  page: PageKey | "other";
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const { content, store, link } = usePortfolio();
  const s = content.header;
  const hero = content.hero;
  const { headerPages } = useStorefront();
  const themeMenu = useMenu();
  const { hasPage } = usePortfolio();
  // The links the owner saved in Dashboard > Menus, in their order. With none, the theme's own five links
  // (the published ones) show, followed by any page the owner added to the header.
  const labels = { home: s.navHome, about: s.navAbout, services: s.navServices, work: s.navWork, contact: s.navContact };
  const defaults = Object.fromEntries(
    MENU.map(([key, field]) => [key, String(theme.editableSections.find((x) => x.id === "header")?.fields.find((f) => f.key === field)?.defaultValue ?? "")])
  );
  const followed = followMenuLinks(headerPages, labels, defaults);
  const menu: Array<{ key: string; label: string; href: string; newTab?: boolean }> = followed
    ? followed
        .map((l) => ({
          key: l.key,
          label: l.label,
          href: l.themeKey ? (hasPage(l.themeKey) ? link(PAGE_PATHS[l.themeKey]) : "") : link(l.href),
          newTab: l.openInNewTab,
        }))
        .filter((l) => l.href)
    : [
        ...themeMenu,
        ...ownerHeaderLinks(headerPages, ["", "about", "services", "work", "contact"]).map((p) => ({ key: p.key, label: p.label, href: link(p.path) })),
      ];
  const active = page === "project" ? "work" : page;
  const [logoFailed, setLogoFailed] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);

  // When the links do not fit the row (any width, any link or website name), show the menu button instead.
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const check = () => {
      // Measure the full row first; the header only stays compact while the row overflows.
      el.setAttribute("data-compact", "false");
      const overflow = el.scrollWidth > el.clientWidth + 1;
      // Phones hide the row by CSS, so a hidden row also needs the menu button.
      const row = el.querySelector(".nav");
      const rowHidden = row ? getComputedStyle(row).display === "none" : false;
      const isCompact = overflow || rowHidden;
      el.setAttribute("data-compact", isCompact ? "true" : "false");
      setCompact(isCompact);
    };
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    Array.from(el.children).forEach((child) => ro?.observe(child));
    document.fonts?.addEventListener?.("loadingdone", check);
    return () => {
      ro?.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", check);
    };
  }, []);

  // Leaving compact mode while the menu is open would leave it open with no button to close it.
  useEffect(() => {
    if (!compact && open) setOpen(false);
  }, [compact, open, setOpen]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen]);

  return (
    <header className="site-header" ref={headerRef} data-compact={compact ? "true" : "false"}>
      <Link className="brand" href={link("/")}>
        {store?.logo_url && !logoFailed ? (
          <img className="brand-logo" src={store.logo_url} alt={s.brandName || store.name} onError={() => setLogoFailed(true)} />
        ) : (
          <>
            <span className="brand-name">{s.brandName}</span>
            {s.tagline ? <span className="brand-tag">{s.tagline}</span> : null}
          </>
        )}
      </Link>
      <nav className="nav" aria-label="Main">
        {menu.map((item) => (
          <Link key={item.key} href={item.href} className={item.key === active ? "is-active" : ""} {...(item.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="header-cta">
        <Pill href={link(s.ctaUrl)} label={s.ctaLabel} data={s} labelKey="ctaLabel" />
      </div>
      <button
        className="menu-btn"
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <X className="ic" aria-hidden /> : <Menu className="ic" aria-hidden />}
      </button>
      {open ? (
        <div className="menu-panel">
          <nav className="menu-nav" aria-label="Mobile">
            {menu.map((item) => (
              <Link key={item.key} href={item.href} className={item.key === active ? "is-active" : ""} onClick={() => setOpen(false)} {...(item.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                <span>{item.label}</span>
                <ArrowUpRight className="ic ic-sm" aria-hidden />
              </Link>
            ))}
          </nav>
          <div className="menu-cta">
            <Pill href={link(s.ctaUrl)} label={s.ctaLabel} data={s} labelKey="ctaLabel" />
          </div>
          <div className="menu-foot">
            <p className="label">{hero.eyebrow}</p>
            <p className="menu-name">
              <span>{hero.firstName}</span> <span className="tone2">{hero.lastName}</span>
            </p>
          </div>
        </div>
      ) : null}
    </header>
  );
}
