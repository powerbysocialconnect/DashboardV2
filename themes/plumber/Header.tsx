"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown, ChevronUp, Menu, Phone, Wrench, X } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { followMenuLinks, ownerHeaderLinks, withAutoBookLink, type FollowedLink, type MenuKey } from "@/lib/themes/websiteMenu";
import { PAGE_PATHS, usePlumber, type PageKey } from "./usePlumber";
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

/** The menu links. The header also passes its button, so a button to /book is not repeated in the menu. */
export function usePlumberMenu({ besideButton = false }: { besideButton?: boolean } = {}): NavItem[] {
  const { content, store, hasPage, link } = usePlumber();
  const s = content.header ?? {};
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

  const serviceItems = Array.isArray(content.services?.items) && content.services.items.length > 0
    ? (content.services.items as Array<{ title?: unknown; slug?: unknown; linkUrl?: unknown; hidden?: unknown }>)
    : [
        { title: "Repairs", slug: "repairs", linkUrl: "/services?service=repairs", hidden: false },
        { title: "Heating", slug: "heating", linkUrl: "/services?service=heating", hidden: false },
        { title: "Bathrooms", slug: "bathrooms", linkUrl: "/services?service=bathrooms", hidden: false },
        { title: "Emergencies", slug: "emergencies", linkUrl: "/services?service=emergencies", hidden: false },
      ];
  const serviceChildren: NavItem[] = serviceItems
    .filter((svc) => svc && !svc.hidden)
    .map((svc, idx) => {
      const slug = String(svc?.slug || svc?.title || `service-${idx + 1}`)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      return {
        key: `services:item-${idx}`,
        label: String(svc?.title ?? "").trim(),
        href: link(String(svc?.linkUrl || `/services?service=${slug}`)),
      };
    })
    .filter((c) => c.label && c.href);

  const themeMenu: NavItem[] = MENU.filter(([key, field]) => hasPage(key) && (key !== "book" || String(s[field] ?? "").trim())).map(([key, field]) => ({
    key,
    label: String(s[field] ?? ""),
    href: link(PAGE_PATHS[key]),
    ...(key === "services" && serviceChildren.length > 0 ? { children: serviceChildren } : {}),
  }));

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
          : ownerHeaderLinks(headerPages, ["", "about", "services", "work", "contact", "blog", "book"]).map((p) => ({
              key: p.key,
              label: p.label,
              href: link(p.path),
            }))),
      ];
  return withAutoBookLink(baseMenu, {
    hasBook: hasPage("book"),
    label: s.navBook,
    href: link(PAGE_PATHS.book),
    button: besideButton ? { label: s.ctaLabel, url: s.ctaUrl } : undefined,
    ownerMenu: Boolean(followed),
  });
}

export default function PlumberHeader({
  page,
  open,
  setOpen,
}: {
  page: PageKey | "other";
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const { content, store, link } = usePlumber();
  const s = content.header ?? {};
  const menu = usePlumberMenu({ besideButton: true });

  const pathname = usePathname() ?? "";
  const onBlog = page === "other" && /\/blog(\/|$)/.test(pathname);
  const onBook = page === "other" && /\/book(\/|$)/.test(pathname);
  const active = page === "project" ? "work" : onBlog ? "blog" : onBook ? "book" : page;

  const [logoFailed, setLogoFailed] = useState(false);
  const [dropKey, setDropKey] = useState<string | null>(null);
  const [mobileExpanded, setMobileExpanded] = useState<Record<string, boolean>>({ services: true });
  const [compact, setCompact] = useState(false);

  const headerRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lastPointerTypeRef = useRef<string | null>(null);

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
      }
      if ((e.target as Element | null)?.closest?.(".bp-nav-item.is-open")) return;
      setDropKey(null);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", close);
    window.addEventListener("focusin", close);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("focusin", close);
    };
  }, [dropKey]);

  // Focus trap and Escape handling for the mobile drawer (including the header close button)
  useEffect(() => {
    if (!open) return;
    const drawer = drawerRef.current;
    const focusables = () => {
      const drawerItems = Array.from(
        drawer?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      );
      const closeBtn = burgerRef.current;
      return closeBtn && !closeBtn.disabled ? [closeBtn, ...drawerItems] : drawerItems;
    };
    const initial = drawer?.querySelector<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    (initial ?? burgerRef.current)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        burgerRef.current?.focus();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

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
  const emergencyPhone = String(s.emergencyPhone ?? "").trim();
  const emergencyDigits = emergencyPhone.replace(/[^+\d]/g, "");
  const emergencyLabel = String(s.emergencyLabel ?? "Emergency plumbing? Call").trim();
  const ctaHref = link(String(s.ctaUrl || "/contact"));
  const ctaBtn = buttonColourProps(s, "ctaLabel", "main", { bg: "var(--pc-accent)", fg: "var(--pc-accent-text)" });

  return (
    <div className="bp-header-wrap">
      {emergencyPhone && emergencyDigits ? (
        <div className="bp-emergency-bar">
          <a className="bp-emergency-link" href={`tel:${emergencyDigits}`}>
            <Phone size={13} aria-hidden />
            <span>
              {emergencyLabel ? `${emergencyLabel} ` : ""}
              {emergencyPhone}
            </span>
          </a>
        </div>
      ) : null}

      <header ref={headerRef} className="bp-header" data-compact={compact ? "true" : "false"}>
        <div className="bp-header-inner">
          <Link className="bp-brand" href={link("/")}>
            {logoSrc && !logoFailed ? (
              <img src={logoSrc} alt={brandName} className="bp-brand-logo" onError={() => setLogoFailed(true)} />
            ) : (
              <span className="bp-brand-badge" aria-hidden="true">
                <Wrench size={15} />
              </span>
            )}
            {brandName ? <span className="bp-brand-name">{brandName}</span> : null}
          </Link>

          <nav aria-label="Main navigation">
            <ul className="bp-nav">
              {menu.map((item) => {
                const kids = item.children ?? [];
                const isOpen = dropKey === item.key;
                return (
                  <li
                    key={item.key}
                    className={`bp-nav-item ${isOpen ? "is-open" : ""}`}
                    onPointerEnter={(e) => {
                      if (e.pointerType === "mouse" && kids.length > 0) setDropKey(item.key);
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === "mouse" && kids.length > 0) setDropKey(null);
                    }}
                  >
                    {kids.length > 0 ? (
                      <>
                        <button
                          ref={(el) => {
                            triggerRefs.current[item.key] = el;
                          }}
                          type="button"
                          className={`bp-nav-link bp-nav-trigger ${active === item.key ? "is-active" : ""}`}
                          aria-expanded={isOpen}
                          aria-haspopup="menu"
                          onPointerDown={(e) => {
                            lastPointerTypeRef.current = e.pointerType;
                          }}
                          onKeyDown={() => {
                            lastPointerTypeRef.current = null;
                          }}
                          onClick={(e) => {
                            const pointerType = lastPointerTypeRef.current;
                            lastPointerTypeRef.current = null;
                            if (pointerType === "mouse" && e.detail > 0) {
                              setDropKey(item.key);
                              return;
                            }
                            setDropKey(isOpen ? null : item.key);
                          }}
                        >
                          <span>{item.label}</span>
                          {isOpen ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}
                        </button>
                        {isOpen ? (
                          <div className="bp-dropdown" role="menu">
                            <Link className="bp-dropdown-link is-featured" href={item.href} onClick={() => setDropKey(null)}>
                              <span>All {item.label.toLowerCase()}</span>
                              <ArrowRight size={14} aria-hidden />
                            </Link>
                            {kids.map((sub) => (
                              <Link
                                key={sub.key}
                                className="bp-dropdown-link"
                                href={sub.href}
                                role="menuitem"
                                onClick={() => setDropKey(null)}
                                {...newTabProps(sub)}
                              >
                                <span>{sub.label}</span>
                              </Link>
                            ))}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <Link
                        className={`bp-nav-link ${active === item.key ? "is-active" : ""}`}
                        href={item.href}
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

          <div className="bp-header-actions">
            {s.ctaLabel && ctaHref ? (
              <Link
                className={`bp-pill bp-pill--accent bp-header-cta ${ctaBtn.className}`.trim()}
                style={ctaBtn.style}
                href={ctaHref}
              >
                <span>{String(s.ctaLabel)}</span>
                <ArrowRight size={15} aria-hidden />
              </Link>
            ) : null}

            <button
              ref={burgerRef}
              type="button"
              className="bp-burger"
              aria-label={open ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
            </button>
          </div>
        </div>

        {open ? (
          <div ref={drawerRef} className="bp-drawer" role="dialog" aria-modal="true" aria-label="Mobile navigation">
            <ul className="bp-drawer-list">
              {menu.map((item) => {
                const kids = item.children ?? [];
                const expanded = Boolean(mobileExpanded[item.key]);
                return (
                  <li key={item.key} className="bp-drawer-item">
                    {kids.length > 0 ? (
                      <>
                        <button
                          type="button"
                          className="bp-drawer-link"
                          aria-expanded={expanded}
                          onClick={() => setMobileExpanded((prev) => ({ ...prev, [item.key]: !expanded }))}
                        >
                          <span>{item.label}</span>
                          {expanded ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
                        </button>
                        {expanded ? (
                          <ul className="bp-drawer-sub">
                            <li>
                              <Link className="bp-drawer-sublink" href={item.href} onClick={() => setOpen(false)}>
                                All {item.label.toLowerCase()}
                              </Link>
                            </li>
                            {kids.map((sub) => (
                              <li key={sub.key}>
                                <Link
                                  className="bp-drawer-sublink"
                                  href={sub.href}
                                  onClick={() => setOpen(false)}
                                  {...newTabProps(sub)}
                                >
                                  {sub.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </>
                    ) : (
                      <Link
                        className="bp-drawer-link"
                        href={item.href}
                        onClick={() => setOpen(false)}
                        {...newTabProps(item)}
                      >
                        <span>{item.label}</span>
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
            {s.ctaLabel && ctaHref ? (
              <div className="bp-drawer-cta">
                <Link
                  className={`bp-pill bp-pill--accent bp-pill--full ${ctaBtn.className}`.trim()}
                  style={ctaBtn.style}
                  href={ctaHref}
                  onClick={() => setOpen(false)}
                >
                  <span>{String(s.ctaLabel)}</span>
                  <ArrowRight size={15} aria-hidden />
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}
      </header>
    </div>
  );
}
