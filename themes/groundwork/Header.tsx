"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import { Pill } from "./parts";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { PAGE_PATHS, usePortfolio, type MenuKey, type PageKey } from "./usePortfolio";
import { followMenuLinks, ownerHeaderLinks, withAutoBookLink, type FollowedLink } from "./menu";
import theme from "./definition";

const MENU: Array<[MenuKey, string]> = [
  ["home", "navHome"],
  ["about", "navAbout"],
  ["services", "navServices"],
  ["work", "navWork"],
  ["contact", "navContact"],
  ["blog", "navBlog"],
  ["book", "navBook"],
];

type NavItem = { key: string; label: string; href: string; newTab?: boolean; children?: NavItem[] };

const newTabProps = (item: NavItem) => (item.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {});

export function useMenu() {
  const { content, hasPage, link } = usePortfolio();
  const s = content.header;
  const labels: Record<string, string> = {
    navHome: s.navHome,
    navAbout: s.navAbout,
    navServices: s.navServices,
    navWork: s.navWork,
    navContact: s.navContact,
    navBlog: s.navBlog,
    navBook: s.navBook,
  };
  return MENU.filter(([key, field]) => hasPage(key) && (key !== "book" || String(labels[field] ?? "").trim())).map(([key, field]) => ({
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
  const labels = { home: s.navHome, about: s.navAbout, services: s.navServices, work: s.navWork, contact: s.navContact, blog: s.navBlog, book: s.navBook };
  const defaults = Object.fromEntries(
    MENU.map(([key, field]) => [key, String(theme.editableSections.find((x) => x.id === "header")?.fields.find((f) => f.key === field)?.defaultValue ?? "")])
  );
  const followed = followMenuLinks(headerPages, labels, defaults);
  const toItem = (l: FollowedLink): NavItem => ({
    key: l.key,
    label: l.label,
    href: l.themeKey ? (hasPage(l.themeKey) ? link(PAGE_PATHS[l.themeKey]) : "") : link(l.href),
    newTab: l.openInNewTab,
    children: l.children.map(toItem).filter((c) => c.href),
  });
  const isFixture = Boolean(store?.id?.startsWith("fixture-"));
  const baseMenu: NavItem[] = followed
    ? followed.map(toItem).flatMap((l) => (l.href ? [l] : l.children ?? []))
    : [
        ...themeMenu,
        ...(isFixture
          ? []
          : ownerHeaderLinks(headerPages, ["", "about", "services", "work", "contact", "blog", "book"]).map((p) => ({ key: p.key, label: p.label, href: link(p.path) }))),
      ];
  const menu: NavItem[] = withAutoBookLink(baseMenu, {
    hasBook: hasPage("book"),
    label: s.navBook,
    href: link(PAGE_PATHS.book),
    button: { label: s.ctaLabel, url: s.ctaUrl },
    ownerMenu: Boolean(followed),
  });
  const pathname = usePathname() ?? "";
  // The blog and booking addresses show inside the theme as "other" pages.
  const onBlog = page === "other" && /\/blog(\/|$)/.test(pathname);
  const onBook = page === "other" && /\/book(\/|$)/.test(pathname);
  const active = page === "project" ? "work" : onBlog ? "blog" : onBook ? "book" : page;
  const [logoFailed, setLogoFailed] = useState(false);
  // Touch screens have no hover: the first tap on a link with a dropdown opens it, the second follows the link.
  const [dropKey, setDropKey] = useState<string | null>(null);
  useEffect(() => {
    if (!dropKey) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
      } else if ((e.target as Element | null)?.closest?.(".nav-drop.is-open")) return;
      setDropKey(null);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("pointerdown", close);
    };
  }, [dropKey]);
  const headerRef = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);

  // Below 960px, or when the links do not fit the row (any width, any link or website name), show the menu button instead.
  const checkRef = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const check = () => {
      // Measure the full row first; the header only stays compact while the row overflows or collides.
      el.setAttribute("data-compact", "false");
      const overflow = el.scrollWidth > el.clientWidth + 1;
      // A long website name does not overflow the grid; it runs over the nav. Measure the text edge instead.
      const row = el.querySelector(".nav") as HTMLElement | null;
      const rowHidden = row ? getComputedStyle(row).display === "none" : false;
      let collides = false;
      const brandName = el.querySelector(".brand-name");
      const cta = el.querySelector(".header-cta");
      if (row && !rowHidden && brandName) {
        const range = document.createRange();
        range.selectNodeContents(brandName);
        const navBox = row.getBoundingClientRect();
        if (range.getBoundingClientRect().right + 24 > navBox.left) collides = true;
        if (cta && cta.getBoundingClientRect().width > 0 && navBox.right + 24 > cta.getBoundingClientRect().left) collides = true;
      }
      // Tablets and small laptops below 960px always use the menu, so the nav never gets squeezed.
      const narrow = typeof window !== "undefined" && window.matchMedia("(max-width: 959px)").matches;
      const isCompact = overflow || rowHidden || collides || narrow;
      el.setAttribute("data-compact", isCompact ? "true" : "false");
      setCompact(isCompact);
    };
    checkRef.current = check;
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    Array.from(el.children).forEach((child) => ro?.observe(child));
    window.addEventListener("resize", check);
    document.fonts?.addEventListener?.("loadingdone", check);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", check);
      document.fonts?.removeEventListener?.("loadingdone", check);
    };
  }, []);

  // A changed website name or link label does not resize the header, so re-check after every render.
  useLayoutEffect(() => {
    checkRef.current();
  });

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
        {menu.map((item) => {
          const isActive = item.key === active || Boolean(item.children?.some((c) => c.key === active));
          if (!item.children?.length) {
            return (
              <Link key={item.key} href={item.href} className={isActive ? "is-active" : ""} {...newTabProps(item)}>
                {item.label}
              </Link>
            );
          }
          // One level of links under this one: opens on hover and on keyboard focus.
          return (
            <div
              key={item.key}
              className={`nav-drop${dropKey === item.key ? " is-open" : ""}`}
              onKeyDown={(e) => {
                // Esc closes the dropdown and leaves focus on its link.
                if (e.key !== "Escape") return;
                const parent = e.currentTarget.querySelector("a");
                setDropKey(null);
                e.currentTarget.classList.add("is-closed");
                parent?.focus();
              }}
              onMouseLeave={(e) => e.currentTarget.classList.remove("is-closed")}
              onFocus={(e) => {
                if ((e.target as Element) === e.currentTarget.querySelector("a")) return;
                e.currentTarget.classList.remove("is-closed");
              }}
            >
              <Link
                href={item.href}
                className={isActive ? "is-active" : ""}
                aria-haspopup="true"
                aria-expanded={dropKey === item.key}
                onClick={(e) => {
                  if (dropKey === item.key || !window.matchMedia("(hover: none)").matches) return;
                  e.preventDefault();
                  setDropKey(item.key);
                }}
                {...newTabProps(item)}
              >
                {item.label}
                <ChevronDown className="nav-caret" aria-hidden />
              </Link>
              <div className="nav-drop-panel">
                {item.children.map((child) => (
                  <Link key={child.key} href={child.href} className={child.key === active ? "is-active" : ""} onClick={() => setDropKey(null)} {...newTabProps(child)}>
                    <span>{child.label}</span>
                    <span className="nav-drop-chip" aria-hidden>
                      <ArrowUpRight className="ic" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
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
              <React.Fragment key={item.key}>
                <Link href={item.href} className={item.key === active ? "is-active" : ""} onClick={() => setOpen(false)} {...newTabProps(item)}>
                  <span>{item.label}</span>
                  <ArrowUpRight className="ic ic-sm" aria-hidden />
                </Link>
                {item.children?.length ? (
                  <div className="menu-subs">
                    {item.children.map((child) => (
                      <Link key={child.key} href={child.href} className={`menu-sub${child.key === active ? " is-active" : ""}`} onClick={() => setOpen(false)} {...newTabProps(child)}>
                        <span>{child.label}</span>
                        <ArrowUpRight className="ic ic-sm" aria-hidden />
                      </Link>
                    ))}
                  </div>
                ) : null}
              </React.Fragment>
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
