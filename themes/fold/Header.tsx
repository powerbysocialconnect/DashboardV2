"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { isBookPath } from "@/lib/bookings/live";
import { bookLinkPlace, ownerHeaderLinks } from "./menu";
import { foldButtonColour, getMenuCategories } from "./parts";
import { PAGE_PATHS, useFold, type PageKey } from "./useFold";
import theme from "./definition";

const HEADER_DEFAULTS = Object.fromEntries(
  (theme.editableSections.find((x) => x.id === "header")?.fields ?? []).map((f) => [f.key, f.defaultValue])
);

export default function FoldHeader({
  page,
  open,
  setOpen,
}: {
  page: PageKey | "other";
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const { content, store, hasPage, isPreview, link } = useFold();
  const { headerPages } = useStorefront();
  const s = content.header;
  const categories = getMenuCategories(content);
  const pathname = usePathname() ?? "";

  const onBlog = page === "other" && /\/blog(\/|$)/.test(pathname);
  const onBook = page === "other" && /\/book(\/|$)/.test(pathname);
  const active = onBlog ? "blog" : onBook ? "book" : page;

  const [ddOpen, setDdOpen] = useState(false);
  const [mobMenuOpen, setMobMenuOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const ddRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDdOpen(false);
    setOpen(false);
  }, [pathname, setOpen]);

  useEffect(() => {
    if (!ddOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (ddRef.current && !ddRef.current.contains(e.target as Node)) setDdOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDdOpen(false);
    };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [ddOpen]);

  const homeHref = link(PAGE_PATHS.home);
  const menuHref = link(PAGE_PATHS.menu);
  const aboutHref = link(PAGE_PATHS.about);
  const visitHref = link(PAGE_PATHS.visit);
  const contactHref = link(PAGE_PATHS.contact);
  const blogHref = hasPage("blog") ? link(PAGE_PATHS.blog) : "";
  const bookHref = hasPage("book") ? link(PAGE_PATHS.book) : "";
  const galleryHref = aboutHref ? `${aboutHref}#gallery` : "";
  const rv = content.reviews;
  const rvItems = Array.isArray(rv?.items) ? rv.items.filter((r: any) => r?.quote) : [];
  const hasReviews = Boolean(rv && rv.enabled !== false && (rvItems.length > 0 || String(rv.ratingNumber ?? "").trim()));
  const reviewsHref = aboutHref && hasReviews ? `${aboutHref}#reviews` : "";

  const book = bookLinkPlace(s, HEADER_DEFAULTS, { live: Boolean(bookHref), headerPages });
  const bookInNav = book.place === "nav";
  const bookInButton = book.place === "button";

  const ctaLabel = bookInButton ? book.label : String(s.ctaLabel || s.navVisit || "").trim();
  const ctaHref = bookInButton ? bookHref : link(s.ctaUrl || PAGE_PATHS.visit);
  // A button to the booking page hides with the bookings; it never falls back to another page.
  const mobileCtaHref = ctaHref || (isBookPath(s.ctaUrl) ? "" : visitHref);
  const ctaPage = bookInButton || isBookPath(s.ctaUrl) ? "book" : "visit";
  const pillColour = foldButtonColour(s, "ctaLabel", "second");

  const brandName = String(s.brandName || store?.name || (isPreview ? "Fold Café" : "")).trim();
  const logoUrl = String(s.logoUrl ?? "").trim();

  const isFixture = Boolean(store?.id?.startsWith("fixture-"));
  const extraLinks = isFixture
    ? []
    : ownerHeaderLinks(headerPages, ["", "menu", "about", "visit", "contact", "blog", "book"]).map((p) => ({
        key: p.key,
        label: p.label,
        href: link(p.path),
      }));

  return (
    <header className="site-header">
      <div className="wrap hd">
        <div className="hd-left">
          <button
            className="menu-btn"
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <span className="i-open">
              <Menu className="ico" aria-hidden />
            </span>
            <span className="i-close">
              <X className="ico" aria-hidden />
            </span>
          </button>

          <Link className="mob-brand" href={homeHref}>
            {logoUrl && !logoFailed ? (
              <img
                src={logoUrl}
                alt={brandName}
                className="mob-logo"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <span className="mob-name" data-long={brandName.length > 12 || undefined}>
                {brandName}
              </span>
            )}
          </Link>

          <nav className="nav" aria-label="Primary">
            {s.navHome ? (
              <Link href={homeHref} aria-current={active === "home" ? "page" : undefined}>
                {s.navHome}
              </Link>
            ) : null}

            {s.navMenu && menuHref ? (
              <div className={`dd ${ddOpen ? "is-open" : ""}`} ref={ddRef}>
                <button
                  type="button"
                  className="dd-btn"
                  aria-expanded={ddOpen}
                  aria-haspopup="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDdOpen((v) => !v);
                  }}
                >
                  {s.navMenu} <ChevronDown className="ico" aria-hidden />
                </button>
                <div className="dd-panel" role="menu">
                  {categories.map((cat, idx) => (
                    <Link
                      key={cat.id}
                      href={`${menuHref}#${cat.id}`}
                      className={idx === 0 ? "is-hi" : undefined}
                      onClick={() => setDdOpen(false)}
                    >
                      <span>{cat.label}</span>
                      <ArrowUpRight className="ico" aria-hidden />
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            {s.navAbout && aboutHref ? (
              <Link href={aboutHref} aria-current={active === "about" ? "page" : undefined}>
                {s.navAbout}
              </Link>
            ) : null}
          </nav>
        </div>

        <div className={bookInNav ? "hd-right has-book" : bookInButton ? "hd-right books" : "hd-right"}>
          <nav className="nav-right" aria-label="Secondary">
            {s.navGallery && galleryHref ? <Link href={galleryHref}>{s.navGallery}</Link> : null}
            {s.navReviews && reviewsHref ? <Link href={reviewsHref}>{s.navReviews}</Link> : null}
            {s.navContact && contactHref ? (
              <Link href={contactHref} aria-current={active === "contact" ? "page" : undefined}>
                {s.navContact}
              </Link>
            ) : null}
            {s.navBlog && blogHref ? (
              <Link href={blogHref} aria-current={active === "blog" ? "page" : undefined}>
                {s.navBlog}
              </Link>
            ) : null}
            {bookInNav ? (
              <Link href={bookHref} aria-current={active === "book" ? "page" : undefined}>
                {book.label}
              </Link>
            ) : null}
            {extraLinks.map((item) =>
              item.href ? (
                <Link key={item.key} href={item.href}>
                  {item.label}
                </Link>
              ) : null
            )}
          </nav>

          {ctaLabel && ctaHref ? (
            <Link
              className={`btn btn--light hd-pill ${pillColour.className}`.trim()}
              href={ctaHref}
              style={pillColour.style}
              aria-current={active === ctaPage ? "page" : undefined}
            >
              {ctaLabel} <ArrowRight className="ico" aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>

      <div className={`m-panel ${open ? "is-open" : ""}`}>
        {s.navHome ? (
          <Link href={homeHref} aria-current={active === "home" ? "page" : undefined} onClick={() => setOpen(false)}>
            {s.navHome}
          </Link>
        ) : null}

        {s.navMenu && menuHref ? (
          <>
            <button
              className="m-row"
              type="button"
              aria-expanded={mobMenuOpen}
              onClick={() => setMobMenuOpen((v) => !v)}
            >
              {s.navMenu} <ChevronDown className="ico" aria-hidden />
            </button>
            <div className={`m-sub ${mobMenuOpen ? "is-open" : ""}`}>
              {categories.map((cat, idx) => (
                <Link
                  key={cat.id}
                  href={`${menuHref}#${cat.id}`}
                  className={idx === 0 ? "is-hi" : undefined}
                  onClick={() => setOpen(false)}
                >
                  {cat.label}
                </Link>
              ))}
            </div>
          </>
        ) : null}

        {s.navAbout && aboutHref ? (
          <Link href={aboutHref} aria-current={active === "about" ? "page" : undefined} onClick={() => setOpen(false)}>
            {s.navAbout}
          </Link>
        ) : null}

        {s.navGallery && galleryHref ? (
          <Link href={galleryHref} onClick={() => setOpen(false)}>
            {s.navGallery}
          </Link>
        ) : null}

        {s.navReviews && reviewsHref ? (
          <Link href={reviewsHref} onClick={() => setOpen(false)}>
            {s.navReviews}
          </Link>
        ) : null}

        {s.navContact && contactHref ? (
          <Link href={contactHref} aria-current={active === "contact" ? "page" : undefined} onClick={() => setOpen(false)}>
            {s.navContact}
          </Link>
        ) : null}

        {s.navBlog && blogHref ? (
          <Link href={blogHref} aria-current={active === "blog" ? "page" : undefined} onClick={() => setOpen(false)}>
            {s.navBlog}
          </Link>
        ) : null}

        {bookInNav ? (
          <Link href={bookHref} aria-current={active === "book" ? "page" : undefined} onClick={() => setOpen(false)}>
            {book.label}
          </Link>
        ) : null}

        {extraLinks.map((item) =>
          item.href ? (
            <Link key={item.key} href={item.href} onClick={() => setOpen(false)}>
              {item.label}
            </Link>
          ) : null
        )}

        {ctaLabel && mobileCtaHref ? (
          <Link className="btn m-book" href={mobileCtaHref} onClick={() => setOpen(false)}>
            {ctaLabel} <ArrowRight className="ico" aria-hidden />
          </Link>
        ) : null}
      </div>
    </header>
  );
}
