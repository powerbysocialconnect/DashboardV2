"use client";

import React, { useEffect, useState } from "react";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { LfbIcon } from "./icons";

export interface LfbSearchHit {
  id: string;
  title: string;
  priceLabel: string;
  image: string;
  href: string;
}

export interface LfbHeaderProps {
  logoLight: string;
  announcementOn: boolean;
  announcementText: string;
  announcementLink?: string;
  tabLabel: string;
  searchPlaceholder: string;
  categories: string[];
  activeCategory: string;
  onSelectCategory: (cat: string) => void;
  showPromoAd: boolean;
  promoImageUrl: string;
  promoHeading: string;
  promoLabel: string;
  promoLink: string;
  promoAlt: string;
  searchHits: (query: string) => LfbSearchHit[];
  homeHref: string;
  stallName: string;
}

const DRESSES_CHILDREN = ["Mini Dresses", "Midi Dresses", "Maxi Dresses", "Occasion Dresses"];

export function LaFamousHeader({
  logoLight,
  announcementOn,
  announcementText,
  announcementLink,
  tabLabel,
  searchPlaceholder,
  categories,
  activeCategory,
  onSelectCategory,
  showPromoAd,
  promoImageUrl,
  promoHeading,
  promoLabel,
  promoLink,
  promoAlt,
  searchHits,
  homeHref,
  stallName,
}: LfbHeaderProps) {
  const { cart } = useStall();
  const [megaOpen, setMegaOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drAccOpen, setDrAccOpen] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMegaOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const trimmed = query.trim();
  const hits = trimmed ? searchHits(trimmed) : [];
  const bagCount = cart.items.reduce((sum, i) => sum + (i.quantity || 1), 0);

  return (
    <header className="lfb-hd">
      {announcementOn && announcementText ? (
        announcementLink ? (
          <a href={announcementLink} className="lfb-ann" style={{ display: "block" }}>
            {announcementText}
          </a>
        ) : (
          <div className="lfb-ann">{announcementText}</div>
        )
      ) : null}

      <div className="lfb-hd-bar">
        <div className="lfb-hd-1">
          <button
            type="button"
            className="lfb-ib lfb-hd-menu"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            <LfbIcon name="menu" />
          </button>

          <a href={homeHref} className="lfb-logo lfb-hd-logo" aria-label={stallName}>
            <img src={logoLight} alt={stallName} />
          </a>

          <span className="lfb-hd-tab" aria-current="page">
            {tabLabel}
          </span>

          <div className="lfb-search" role="search">
            <LfbIcon name="search" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              autoComplete="off"
            />
            {trimmed ? (
              <button type="button" className="lfb-s-clear" aria-label="Clear search" onClick={() => setQuery("")}>
                <LfbIcon name="close-x" />
              </button>
            ) : null}
            {trimmed ? (
              <div className="lfb-s-panel" role="listbox" aria-label="Search results">
                {hits.length === 0 ? (
                  <p className="lfb-s-note">No items found for &ldquo;{trimmed}&rdquo;.</p>
                ) : (
                  hits.slice(0, 6).map((hit) => (
                    <a key={hit.id} href={hit.href} onClick={() => setQuery("")}>
                      <img src={hit.image} alt={hit.title} />
                      <span>{hit.title}</span>
                      <b>{hit.priceLabel}</b>
                    </a>
                  ))
                )}
              </div>
            ) : null}
          </div>

          <div className="lfb-hd-tools">
            <button
              type="button"
              className="lfb-ib"
              aria-label={`Open bag (${bagCount} ${bagCount === 1 ? "item" : "items"})`}
              onClick={() => cart.setOpen(true)}
            >
              <LfbIcon name="bag" />
              {bagCount > 0 ? <span className="lfb-badge">{bagCount}</span> : null}
            </button>
          </div>
        </div>
      </div>

      <nav className="lfb-cats" aria-label="Categories">
        <ul>
          {categories.map((cat) => {
            const isDresses = cat.toLowerCase() === "dresses";
            const isActive = activeCategory.toLowerCase() === cat.toLowerCase() || (isDresses && megaOpen);
            return (
              <li
                key={cat}
                className="lfb-cat"
                onMouseEnter={() => isDresses && setMegaOpen(true)}
                onMouseLeave={() => isDresses && setMegaOpen(false)}
              >
                <button
                  type="button"
                  data-t={cat}
                  aria-expanded={isDresses ? megaOpen : undefined}
                  className={`lfb-cat-b${isDresses ? " has-mega" : ""}${isActive ? " is-open" : ""}`}
                  onClick={() => {
                    if (isDresses) setMegaOpen((v) => !v);
                    onSelectCategory(cat);
                  }}
                >
                  <span>{cat}</span>
                  {isDresses ? <LfbIcon name="chevron-down" /> : null}
                </button>
              </li>
            );
          })}
        </ul>

        {megaOpen ? (
          <>
            <div className="lfb-mega" onMouseEnter={() => setMegaOpen(true)} onMouseLeave={() => setMegaOpen(false)}>
              <div className="lfb-mega-in">
                <h2 className="lfb-mega-h">Dresses</h2>
                <div className="lfb-mega-row">
                  <div className="lfb-mega-l">
                    <ul>
                      {DRESSES_CHILDREN.map((kid) => (
                        <li key={kid}>
                          <a
                            href="#lfb-arrivals"
                            onClick={() => {
                              setMegaOpen(false);
                              onSelectCategory("Dresses");
                            }}
                          >
                            {kid}
                          </a>
                        </li>
                      ))}
                    </ul>
                    <a
                      href="#lfb-arrivals"
                      className="lfb-mega-all"
                      onClick={() => {
                        setMegaOpen(false);
                        onSelectCategory("Dresses");
                      }}
                    >
                      SHOP ALL DRESSES
                    </a>
                  </div>
                  {showPromoAd && promoImageUrl ? (
                    <div className="lfb-mega-ad">
                      <img src={promoImageUrl} alt={promoAlt} />
                      <div>
                        <p>{promoHeading}</p>
                        <a href={promoLink} className="lfb-lk" onClick={() => setMegaOpen(false)}>
                          {promoLabel}
                        </a>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="lfb-mega-scrim" onClick={() => setMegaOpen(false)} aria-hidden="true" />
          </>
        ) : null}
      </nav>

      {menuOpen ? (
        <div
          className="lfb-drawer-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false);
          }}
        >
          <div className="lfb-dr-in">
            <div className="lfb-dr-top">
              <a href={homeHref} className="lfb-logo lfb-dr-logo" aria-label={stallName}>
                <img src={logoLight} alt={stallName} />
              </a>
              <button type="button" className="lfb-ib lfb-dr-x" aria-label="Close menu" onClick={() => setMenuOpen(false)}>
                <LfbIcon name="close-x" />
              </button>
            </div>
            <p className="lfb-dr-tab">{tabLabel}</p>
            <div className="lfb-dr-group">
              <button
                type="button"
                className="lfb-dr-acc"
                aria-expanded={drAccOpen}
                onClick={() => setDrAccOpen((v) => !v)}
              >
                <span>Dresses</span>
                <LfbIcon name="chevron-down" />
              </button>
              {drAccOpen
                ? DRESSES_CHILDREN.map((kid) => (
                    <a
                      key={kid}
                      href="#lfb-arrivals"
                      className="lfb-dr-kid"
                      onClick={() => {
                        setMenuOpen(false);
                        onSelectCategory("Dresses");
                      }}
                    >
                      <span>{kid}</span>
                      <LfbIcon name="chevron-right" />
                    </a>
                  ))
                : null}
              {showPromoAd && promoImageUrl ? (
                <div className="lfb-dr-ad">
                  <img src={promoImageUrl} alt={promoAlt} />
                  <div>
                    <p>{promoHeading}</p>
                    <a href={promoLink} className="lfb-lk" onClick={() => setMenuOpen(false)}>
                      {promoLabel}
                    </a>
                  </div>
                </div>
              ) : null}
            </div>
            {categories
              .filter((c) => c.toLowerCase() !== "dresses")
              .map((cat) => (
                <a
                  key={cat}
                  href="#lfb-arrivals"
                  className="lfb-dr-cat"
                  onClick={() => {
                    setMenuOpen(false);
                    onSelectCategory(cat);
                  }}
                >
                  <span>{cat}</span>
                  <LfbIcon name="chevron-right" />
                </a>
              ))}
          </div>
        </div>
      ) : null}
    </header>
  );
}

export function LaFamousFooter({
  logoDark,
  stallName,
  groups,
}: {
  logoDark: string;
  stallName: string;
  groups: Array<{ heading: string; links: string[] }>;
}) {
  return (
    <footer className="lfb-ft">
      <div className="lfb-ft-in">
        <a href="#top" className="lfb-logo lfb-ft-logo" aria-label={stallName}>
          <img src={logoDark} alt={stallName} />
        </a>
        <div className="lfb-ft-links">
          {groups.map((g) => (
            <div key={g.heading}>
              <h2>{g.heading}</h2>
              <ul>
                {g.links.map((label) => (
                  <li key={label}>
                    <a href="#lfb-arrivals" className="lfb-lk">
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="lfb-ft-short">
          Help<span className="lfb-sl">  ·  </span>About<span className="lfb-sl">  ·  </span>Instagram
        </p>
        <div className="lfb-ft-legal">
          <p>
            Privacy<span className="lfb-sl">  ·  </span>Terms<span className="lfb-sl">  ·  </span>Returns
          </p>
          <p>&copy; {new Date().getFullYear()} {stallName}</p>
        </div>
      </div>
    </footer>
  );
}
