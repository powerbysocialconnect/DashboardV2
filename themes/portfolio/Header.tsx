"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Pill } from "./parts";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { PAGE_PATHS, usePortfolio, type MenuKey, type PageKey } from "./usePortfolio";
import { ownerHeaderLinks } from "./menu";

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
  // Pages the owner added and put in the header menu follow the theme's own links.
  const menu = [
    ...themeMenu,
    ...ownerHeaderLinks(headerPages, ["", "about", "services", "work", "contact"]).map((p) => ({ key: p.key, label: p.label, href: link(p.path) })),
  ];
  const active = page === "project" ? "work" : page;
  const [logoFailed, setLogoFailed] = useState(false);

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
    <header className="site-header">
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
          <Link key={item.key} href={item.href} className={item.key === active ? "is-active" : ""}>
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
              <Link key={item.key} href={item.href} className={item.key === active ? "is-active" : ""} onClick={() => setOpen(false)}>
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
