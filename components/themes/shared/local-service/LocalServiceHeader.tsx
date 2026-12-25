"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Menu, Phone, X } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { followMenuLinks, ownerHeaderLinks, withAutoBookLink, type FollowedLink, type MenuKey } from "@/lib/themes/websiteMenu";
import { ActionButton, resolveActionHref, SectionMark, telHref } from "./LocalServiceShared";

export interface LocalServiceNavItem {
  key: string;
  label: string;
  href: string;
  newTab?: boolean;
  children?: LocalServiceNavItem[];
}

export interface LocalServiceHeaderProps {
  data: Record<string, any>;
  activeKey?: string;
  isPreview?: boolean;
  sectionId?: string;
  label?: string;
  /** Checks whether a built-in theme page (home/about/services/work/contact/blog) is available. */
  hasPage: (key: MenuKey) => boolean;
  /** Maps a built-in MenuKey to its path (e.g. "/about", "/services"). */
  pagePaths: Record<MenuKey, string>;
  /** Resolves internal paths to live/preview hrefs. */
  link: (path: string) => string;
  /** Default labels for built-in nav keys, used by followMenuLinks to detect editor renames. */
  themeNavDefaults?: Partial<Record<MenuKey, string>>;
  className?: string;
}

const BUILTIN_MENU: Array<[MenuKey, string]> = [
  ["home", "navHome"],
  ["about", "navAbout"],
  ["services", "navServices"],
  ["work", "navWork"],
  ["contact", "navContact"],
  ["blog", "navBlog"],
  ["book", "navBook"],
];

const newTabProps = (item: LocalServiceNavItem) =>
  item.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {};

export function LocalServiceHeader({
  data,
  activeKey = "home",
  isPreview,
  sectionId = "header",
  label = "Header and menu",
  hasPage,
  pagePaths,
  link,
  themeNavDefaults = {},
  className = "",
}: LocalServiceHeaderProps) {
  const { store, headerPages } = useStorefront();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropKey, setDropKey] = useState<string | null>(null);
  const [mobileExpanded, setMobileExpanded] = useState<Record<string, boolean>>({});
  const [compact, setCompact] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const editorLabels: Partial<Record<MenuKey, string>> = {
    home: String(data.navHome ?? "").trim(),
    about: String(data.navAbout ?? "").trim(),
    services: String(data.navServices ?? "").trim(),
    work: String(data.navWork ?? "").trim(),
    contact: String(data.navContact ?? "").trim(),
    blog: String(data.navBlog ?? "").trim(),
    book: String(data.navBook ?? "").trim(),
  };

  const builtinItems: LocalServiceNavItem[] = BUILTIN_MENU
    .filter(([key, field]) => hasPage(key) && String(data[field] ?? "").trim())
    .map(([key, field]) => ({
      key,
      label: String(data[field]),
      href: link(pagePaths[key]),
    }));

  const followed = followMenuLinks(headerPages, editorLabels, themeNavDefaults);
  const toNavItem = (item: FollowedLink): LocalServiceNavItem => ({
    key: item.key,
    label: item.label,
    href: item.themeKey ? (hasPage(item.themeKey) ? link(pagePaths[item.themeKey]) : "") : link(item.href),
    newTab: item.openInNewTab,
    children: item.children.map(toNavItem).filter((c) => c.href),
  });

  const baseMenu: LocalServiceNavItem[] = followed
    ? followed.map(toNavItem).flatMap((l) => (l.href ? [l] : l.children ?? []))
    : [
        ...builtinItems,
        ...ownerHeaderLinks(headerPages, ["", "about", "services", "work", "contact", "blog", "book"]).map((p) => ({
          key: p.key,
          label: p.label,
          href: link(p.path),
        })),
      ];
  const menu: LocalServiceNavItem[] = withAutoBookLink(baseMenu, {
    hasBook: hasPage("book"),
    label: data.navBook,
    href: link(pagePaths.book),
    button: { label: data.ctaLabel, url: data.ctaUrl },
    ownerMenu: Boolean(followed),
  });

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
      } else if ((e.target as Element | null)?.closest?.(".pc-ls-nav-item.is-open")) {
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
      if (!isCompact) setMobileOpen(false);
    };
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    window.addEventListener("resize", check);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", check);
    };
  }, [menu.length, data.brandName, data.emergencyPhone, data.ctaLabel]);

  const logoSrc = String(store?.logo_url ?? "").trim();
  const brandName = String(data.brandName || store?.name || "").trim();
  const phoneHref = telHref(data.emergencyPhone);
  const ctaHref = resolveActionHref(data.ctaUrl || "/contact", link);

  return (
    <SectionMark sectionId={sectionId} label={label} isPreview={isPreview}>
      <header ref={headerRef} className={`pc-ls-header ${className}`.trim()} data-compact={compact ? "true" : "false"}>
        <div className="pc-ls-header-inner">
          <Link className="pc-ls-brand" href={link("/")}>
            {logoSrc && !logoFailed ? (
              <img
                src={logoSrc}
                alt={brandName}
                className="pc-ls-brand-logo"
                onError={() => setLogoFailed(true)}
              />
            ) : null}
            <span className="pc-ls-brand-text">
              {brandName ? <span className="pc-ls-brand-name">{brandName}</span> : null}
              {data.tagline ? <span className="pc-ls-brand-tagline">{data.tagline}</span> : null}
            </span>
          </Link>

          <nav aria-label="Main navigation">
            <ul className="pc-ls-nav">
              {menu.map((item) => {
                const kids = item.children ?? [];
                const isOpen = dropKey === item.key;
                return (
                  <li key={item.key} className={`pc-ls-nav-item ${isOpen ? "is-open" : ""}`}>
                    {kids.length > 0 ? (
                      <>
                        <div style={{ display: "inline-flex", alignItems: "center" }}>
                          <Link
                            className="pc-ls-nav-link"
                            href={item.href}
                            aria-current={activeKey === item.key ? "page" : undefined}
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
                            <span>{item.label}</span>
                          </Link>
                          <button
                            ref={(el) => {
                              triggerRefs.current[item.key] = el;
                            }}
                            type="button"
                            className="pc-ls-nav-toggle"
                            aria-expanded={isOpen}
                            aria-haspopup="true"
                            aria-label={`${item.label} submenu`}
                            onClick={() => setDropKey(isOpen ? null : item.key)}
                            style={{ paddingLeft: "0.25rem", paddingRight: "0.4rem" }}
                          >
                            <ChevronDown size={15} aria-hidden />
                          </button>
                        </div>
                        <ul className="pc-ls-dropdown">
                          {kids.map((child) => (
                            <li key={child.key}>
                              <Link
                                className="pc-ls-dropdown-link"
                                href={child.href}
                                {...newTabProps(child)}
                                onClick={() => setDropKey(null)}
                              >
                                {child.label}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <Link
                        className="pc-ls-nav-link"
                        href={item.href}
                        aria-current={activeKey === item.key ? "page" : undefined}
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

          <div className="pc-ls-header-actions">
            {phoneHref && data.emergencyPhone ? (
              <a className="pc-ls-header-phone" href={phoneHref}>
                <Phone size={15} aria-hidden />
                <span>{data.emergencyLabel ? `${data.emergencyLabel} ${data.emergencyPhone}` : data.emergencyPhone}</span>
              </a>
            ) : null}

            <div className="pc-ls-header-cta-desktop">
              <ActionButton
                href={ctaHref}
                label={String(data.ctaLabel ?? "")}
                data={data}
                labelKey="ctaLabel"
                slot="main"
              />
            </div>

            <button
              type="button"
              className="pc-ls-menu-btn"
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
            </button>
          </div>
        </div>

        {compact && mobileOpen ? (
          <div className="pc-ls-mobile-drawer">
            <ul className="pc-ls-mobile-list">
              {menu.map((item) => {
                const kids = item.children ?? [];
                const expanded = Boolean(mobileExpanded[item.key]);
                return (
                  <li key={item.key}>
                    <div className="pc-ls-mobile-row">
                      <Link
                        className="pc-ls-mobile-link"
                        href={item.href}
                        aria-current={activeKey === item.key ? "page" : undefined}
                        {...newTabProps(item)}
                        onClick={() => setMobileOpen(false)}
                      >
                        {item.label}
                      </Link>
                      {kids.length > 0 ? (
                        <button
                          type="button"
                          className="pc-ls-menu-btn"
                          style={{ display: "inline-flex" }}
                          aria-expanded={expanded}
                          aria-label={`Toggle ${item.label} submenu`}
                          onClick={() => setMobileExpanded((prev) => ({ ...prev, [item.key]: !expanded }))}
                        >
                          <ChevronDown
                            size={18}
                            style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }}
                            aria-hidden
                          />
                        </button>
                      ) : null}
                    </div>
                    {kids.length > 0 && expanded ? (
                      <ul className="pc-ls-mobile-sub">
                        {kids.map((child) => (
                          <li key={child.key}>
                            <Link
                              className="pc-ls-mobile-link"
                              href={child.href}
                              {...newTabProps(child)}
                              onClick={() => setMobileOpen(false)}
                            >
                              {child.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem", marginTop: "1rem" }}>
              {phoneHref && data.emergencyPhone ? (
                <a className="pc-ls-btn pc-ls-btn--second" href={phoneHref}>
                  <Phone size={16} aria-hidden />
                  <span>{data.emergencyLabel ? `${data.emergencyLabel} ${data.emergencyPhone}` : data.emergencyPhone}</span>
                </a>
              ) : null}
              <ActionButton
                href={ctaHref}
                label={String(data.ctaLabel ?? "")}
                data={data}
                labelKey="ctaLabel"
                slot="main"
              />
            </div>
          </div>
        ) : null}
      </header>
    </SectionMark>
  );
}
