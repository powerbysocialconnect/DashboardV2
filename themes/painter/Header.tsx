"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown, ChevronUp, Menu, X } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { followMenuLinks, ownerHeaderLinks, withAutoBookLink, type FollowedLink, type MenuKey } from "@/lib/themes/websiteMenu";
import { PAGE_PATHS, usePainter, type PageKey } from "./usePainter";
import theme from "./definition";

const MENU: Array<[MenuKey, string]> = [
  ["services", "navServices"],
  ["work", "navWork"],
  ["about", "navAbout"],
  ["blog", "navBlog"],
  ["contact", "navContact"],
  ["book", "navBook"],
];

type NavItem = { key: string; label: string; href: string; newTab?: boolean; children?: NavItem[] };

const newTabProps = (item: NavItem) => (item.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {});

export function useMenu() {
  const { content, hasPage, link } = usePainter();
  const s = content.header;
  return MENU.filter(([key, field]) => hasPage(key) && (key !== "book" || String(s[field] ?? "").trim())).map(([key, field]) => ({
    key,
    label: String(s[field] ?? ""),
    href: link(PAGE_PATHS[key]),
  }));
}

export default function PainterHeader({
  page,
  open,
  setOpen,
}: {
  page: PageKey | "other";
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const { content, store, hasPage, link } = usePainter();
  const s = content.header;
  const { headerPages } = useStorefront();

  const labels = {
    home: s.navHome,
    about: s.navAbout,
    services: s.navServices,
    work: s.navWork,
    contact: s.navContact,
    blog: s.navBlog,
    book: s.navBook,
  };
  const defaults = Object.fromEntries(
    MENU.map(([key, field]) => [
      key,
      String(theme.editableSections.find((x) => x.id === "header")?.fields.find((f) => f.key === field)?.defaultValue ?? ""),
    ])
  );

  const serviceItems = Array.isArray(content.services?.items)
    ? (content.services.items as Array<{ title?: unknown; linkUrl?: unknown }>)
    : [];
  const serviceChildren: NavItem[] = serviceItems
    .map((svc, idx) => ({
      key: `services:item-${idx}`,
      label: String(svc?.title ?? "").trim(),
      href: link(String(svc?.linkUrl || `/services#service-${idx + 1}`)),
    }))
    .filter((c) => c.label && c.href);

  const themeMenu: NavItem[] = MENU.filter(([key, field]) => hasPage(key) && (key !== "book" || String(s[field] ?? "").trim())).map(([key, field]) => ({
    key,
    label: String(s[field] ?? ""),
    href: link(PAGE_PATHS[key]),
    ...(key === "services" && serviceChildren.length > 0 ? { children: serviceChildren } : {}),
  }));

  const followed = followMenuLinks(headerPages, labels, defaults);
  const toItem = (l: FollowedLink): NavItem => {
    const mappedChildren = l.children.map(toItem).filter((c) => c.href);
    const children =
      mappedChildren.length > 0
        ? mappedChildren
        : l.themeKey === "services" && serviceChildren.length > 0
          ? serviceChildren
          : [];
    return {
      key: l.key,
      label: l.label,
      href: l.themeKey ? (hasPage(l.themeKey) ? link(PAGE_PATHS[l.themeKey]) : "") : link(l.href),
      newTab: l.openInNewTab,
      ...(children.length > 0 ? { children } : {}),
    };
  };

  const isFixture = Boolean(store?.id?.startsWith("fixture-"));
  const baseMenu: NavItem[] = followed
    ? followed.map(toItem).flatMap((l) => (l.href ? [l] : l.children ?? []))
    : [
        ...themeMenu,
        ...(isFixture
          ? []
          : ownerHeaderLinks(headerPages, ["", "about", "services", "work", "contact", "blog", "book"]).map((p) => ({
              key: p.key,
              label: p.label,
              href: link(p.path),
            }))),
      ];
  const menu: NavItem[] = withAutoBookLink(baseMenu, {
    hasBook: hasPage("book"),
    label: s.navBook,
    href: link(PAGE_PATHS.book),
    button: { label: s.ctaLabel, url: s.ctaUrl },
    ownerMenu: Boolean(followed),
  });

  const pathname = usePathname() ?? "";
  const onBlog = page === "other" && /\/blog(\/|$)/.test(pathname);
  const onBook = page === "other" && /\/book(\/|$)/.test(pathname);
  const active = page === "project" ? "work" : onBlog ? "blog" : onBook ? "book" : page;

  const [logoFailed, setLogoFailed] = useState(false);
  const [dropKey, setDropKey] = useState<string | null>(null);
  const [mobileExpanded, setMobileExpanded] = useState<Record<string, boolean>>({ services: true });
  const [compact, setCompact] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!dropKey) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        e.preventDefault();
        const trigger = triggerRefs.current[dropKey];
        setDropKey(null);
        trigger?.focus();
        return;
      } else if ((e.target as Element | null)?.closest?.(".ao-nav-item.is-open")) {
        return;
      }
      setDropKey(null);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("pointerdown", close);
    };
  }, [dropKey]);

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const check = () => {
      el.setAttribute("data-compact", "false");
      const overflow = el.scrollWidth > el.clientWidth + 1;
      const narrow = typeof window !== "undefined" && window.matchMedia("(max-width: 959px)").matches;
      const isCompact = overflow || narrow;
      el.setAttribute("data-compact", isCompact ? "true" : "false");
      setCompact(isCompact);
      if (!isCompact) setOpen(false);
    };
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    window.addEventListener("resize", check);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", check);
    };
  }, [menu.length, s.brandName, s.ctaLabel, setOpen]);

  const logoSrc = String(store?.logo_url ?? "").trim();
  const brandName = String(s.brandName || store?.name || "").trim();
  const ctaHref = link(String(s.ctaUrl || "/contact"));
  const ctaBtn = buttonColourProps(s, "ctaLabel", "main", { bg: "var(--pc-accent)", fg: "var(--pc-accent-text)" });

  return (
    <header ref={headerRef} className="ao-header" data-compact={compact ? "true" : "false"}>
      <div className="ao-header-inner">
        <Link className="ao-brand" href={link("/")}>
          {logoSrc && !logoFailed ? (
            <img src={logoSrc} alt={brandName} className="ao-brand-logo" onError={() => setLogoFailed(true)} />
          ) : null}
          {brandName ? <span className="ao-brand-name">{brandName}</span> : null}
        </Link>

        <nav aria-label="Main navigation">
          <ul className="ao-nav">
            {menu.map((item) => {
              const kids = item.children ?? [];
              const isOpen = dropKey === item.key;
              return (
                <li
                  key={item.key}
                  className={`ao-nav-item ${isOpen ? "is-open" : ""}`}
                  onMouseEnter={() => {
                    if (kids.length > 0) setDropKey(item.key);
                  }}
                  onMouseLeave={() => {
                    if (kids.length > 0) setDropKey((cur) => (cur === item.key ? null : cur));
                  }}
                >
                  {kids.length > 0 ? (
                    <>
                      <div className="ao-nav-row">
                        <Link
                          className="ao-nav-link"
                          href={item.href}
                          aria-current={active === item.key ? "page" : undefined}
                          {...newTabProps(item)}
                          onClick={(e) => {
                            if (typeof window !== "undefined" && window.matchMedia("(hover: none)").matches && !isOpen) {
                              e.preventDefault();
                              setDropKey(item.key);
                            } else {
                              setDropKey(null);
                            }
                          }}
                        >
                          {item.label}
                        </Link>
                        <button
                          ref={(el) => {
                            triggerRefs.current[item.key] = el;
                          }}
                          type="button"
                          className="ao-nav-caret"
                          aria-expanded={isOpen}
                          aria-haspopup="true"
                          aria-label={`${item.label} submenu`}
                          onClick={() => setDropKey(isOpen ? null : item.key)}
                        >
                          {isOpen ? <ChevronUp size={15} aria-hidden /> : <ChevronDown size={15} aria-hidden />}
                        </button>
                      </div>
                      <ul className="ao-dropdown">
                        {kids.map((child) => (
                          <li key={child.key}>
                            <Link
                              className="ao-dropdown-link"
                              href={child.href}
                              {...newTabProps(child)}
                              onClick={() => setDropKey(null)}
                            >
                              <span>{child.label}</span>
                              <ArrowRight size={15} className="ao-drop-arrow" aria-hidden />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <Link
                      className="ao-nav-link"
                      href={item.href}
                      aria-current={active === item.key ? "page" : undefined}
                      {...newTabProps(item)}
                    >
                      {item.label}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ao-header-right">
          {s.ctaLabel && ctaHref ? (
            <Link
              className={`ao-pill ao-pill--accent ao-header-cta ${ctaBtn.className}`.trim()}
              style={ctaBtn.style}
              href={ctaHref}
            >
              <span>{s.ctaLabel}</span>
              <ArrowRight size={16} aria-hidden />
            </Link>
          ) : null}

          <button
            type="button"
            className="ao-menu-toggle"
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
        </div>
      </div>

      {compact && open ? (
        <div className="ao-mobile-drawer">
          <ul className="ao-mobile-list">
            {menu.map((item) => {
              const kids = item.children ?? [];
              const expanded = Boolean(mobileExpanded[item.key]);
              return (
                <li key={item.key} className="ao-mobile-item">
                  <div className="ao-mobile-row">
                    <Link
                      className="ao-mobile-link"
                      href={item.href}
                      aria-current={active === item.key ? "page" : undefined}
                      {...newTabProps(item)}
                      onClick={() => setOpen(false)}
                    >
                      {item.label}
                    </Link>
                    {kids.length > 0 ? (
                      <button
                        type="button"
                        className="ao-mobile-chevron"
                        aria-expanded={expanded}
                        aria-label={`Toggle ${item.label} submenu`}
                        onClick={() => setMobileExpanded((prev) => ({ ...prev, [item.key]: !expanded }))}
                      >
                        {expanded ? <ChevronUp size={18} aria-hidden /> : <ChevronDown size={18} aria-hidden />}
                      </button>
                    ) : null}
                  </div>
                  {kids.length > 0 && expanded ? (
                    <ul className="ao-mobile-sub">
                      {kids.map((child) => (
                        <li key={child.key}>
                          <Link
                            className="ao-mobile-sub-link"
                            href={child.href}
                            {...newTabProps(child)}
                            onClick={() => setOpen(false)}
                          >
                            <span>{child.label}</span>
                            <ArrowRight size={15} className="ao-drop-arrow" aria-hidden />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <div className="ao-mobile-footer">
            {s.ctaLabel && ctaHref ? (
              <Link
                className={`ao-pill ao-pill--accent ao-mobile-cta ${ctaBtn.className}`.trim()}
                style={ctaBtn.style}
                href={ctaHref}
                onClick={() => setOpen(false)}
              >
                <span>{s.ctaLabel}</span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            ) : null}
            {(() => {
              const phone = String(s.emergencyPhone || content.contact_page?.phone || "01632 960 146").trim();
              const digits = phone.replace(/[^+\d]/g, "");
              return phone && digits ? (
                <a className="ao-mobile-phone" href={`tel:${digits}`} onClick={() => setOpen(false)}>
                  {phone}
                </a>
              ) : null;
            })()}
          </div>
        </div>
      ) : null}
    </header>
  );
}
