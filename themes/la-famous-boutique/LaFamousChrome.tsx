"use client";

import React, { useEffect, useRef, useState } from "react";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { StallReportSheet } from "@/components/themes/stall-kit/StallReportSheet";
import { StallQRCode, downloadStallQR } from "@/components/themes/stall-kit/StallQRCode";
import { SAMPLE_SOCIAL_SVGS } from "@/components/themes/stall-kit/sampleSocials";
import type { StallCategoryNode } from "@/lib/stalls/categories";
import { LA_FAMOUS_PRESET } from "./definition";
import { buildLfbWishlistHref } from "./hypeAndLooks";
import { LfbIcon } from "./icons";
import { lfbAnnouncementAttrs, lfbSectionAttrs } from "./sectionColours";
import { useLfbWishlist } from "./useLfbWishlist";
import { stallPhotoSrcSet } from "@/lib/stalls/photoVariants";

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
  announcementBg?: string;
  announcementTextColor?: string;
  tabLabel: string;
  searchPlaceholder: string;
  categories: StallCategoryNode[];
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
  cartHref: string;
  stallName: string;
  onMessageSeller?: () => void;
  messageLabel?: string;
  profileSocials?: unknown;
  shopHref?: string;
  shopNavLabel?: string;
}

export function LaFamousHeader({
  logoLight,
  announcementOn,
  announcementText,
  announcementLink,
  announcementBg,
  announcementTextColor,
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
  cartHref,
  stallName,
  onMessageSeller,
  messageLabel = "Message us",
  profileSocials,
  shopHref: shopHrefProp,
  shopNavLabel = "Shop all",
}: LfbHeaderProps) {
  const { cart, isPreview, isSample, stall, sectionStyle } = useStall();
  const annAttrs = lfbAnnouncementAttrs(sectionStyle("announcement_bar"), announcementBg, announcementTextColor);
  const hdrAttrs = lfbSectionAttrs(sectionStyle("header"));
  const headerLogoSrc =
    hdrAttrs["data-own-bg-dark"] === "" &&
    logoLight.includes("lafamous-editorial-serif-light.svg")
      ? logoLight.replace("lafamous-editorial-serif-light.svg", "lafamous-editorial-serif-dark.svg")
      : logoLight;
  const shopHref =
    shopHrefProp ||
    (isPreview
      ? `${homeHref}${homeHref.includes("?") ? "&" : "?"}pf=shop`
      : `${homeHref.replace(/\/$/, "")}/shop`);
  const wishlist = useLfbWishlist();
  const savedCount = wishlist.count;
  const [openMegaId, setOpenMegaId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openAccordions, setOpenAccordions] = useState<Set<string>>(() => {
    const firstWithKids = categories.find((c) => c.children.length > 0);
    return new Set(firstWithKids ? [firstWithKids.id] : []);
  });
  const [query, setQuery] = useState("");
  const navRef = useRef<HTMLElement | null>(null);
  const openedByHoverRef = useRef(false);

  const openNode = openMegaId
    ? categories.find((c) => c.id === openMegaId && c.children.length > 0) ?? null
    : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMegaId(null);
        openedByHoverRef.current = false;
        setMenuOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMegaId(null);
        openedByHoverRef.current = false;
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  const toggleAccordion = (id: string) => {
    setOpenAccordions((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isNodeActive = (node: StallCategoryNode) => {
    const f = activeCategory.trim().toLowerCase();
    if (!f) return false;
    return (
      node.id.toLowerCase() === f ||
      node.slug.toLowerCase() === f ||
      node.name.toLowerCase() === f ||
      node.children.some(
        (c) => c.id.toLowerCase() === f || c.slug.toLowerCase() === f || c.name.toLowerCase() === f
      )
    );
  };

  const trimmed = query.trim();
  const hits = trimmed ? searchHits(trimmed) : [];
  const bagCount = cart.items.reduce((sum, i) => sum + (i.quantity || 1), 0);

  return (
    <header className="lfb-hd">
      {announcementOn && announcementText ? (
        announcementLink ? (
          <a
            href={announcementLink}
            className="lfb-ann"
            data-own-bg={annAttrs["data-own-bg"]}
            data-own-ink={annAttrs["data-own-ink"]}
            style={{
              display: "block",
              ...annAttrs.style,
            }}
            data-pc-section="announcement_bar"
            data-editor-section={isPreview ? "announcement_bar" : undefined}
          >
            {announcementText}
          </a>
        ) : (
          <div
            className="lfb-ann"
            data-pc-section="announcement_bar"
            data-editor-section={isPreview ? "announcement_bar" : undefined}
            {...annAttrs}
          >
            {announcementText}
          </div>
        )
      ) : null}

      <div
        className="lfb-hd-bar"
        data-pc-section="header"
        data-editor-section={isPreview ? "header" : undefined}
        {...hdrAttrs}
      >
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
            <img src={headerLogoSrc} alt={stallName} />
          </a>

          {tabLabel.trim() ? (
            <span className="lfb-hd-tab" aria-current="page">
              {tabLabel.trim()}
            </span>
          ) : null}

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
                      <img
                        src={hit.image}
                        srcSet={stallPhotoSrcSet(hit.image)}
                        sizes={stallPhotoSrcSet(hit.image) ? "64px" : undefined}
                        alt={hit.title}
                        width={64}
                        height={85}
                        loading="lazy"
                        decoding="async"
                      />
                      <span>{hit.title}</span>
                      <b>{hit.priceLabel}</b>
                    </a>
                  ))
                )}
              </div>
            ) : null}
          </div>

          <div className="lfb-hd-tools">
            <LaFamousSocials stall={stall} profileSocials={profileSocials} isSample={isSample} className="lfb-hd-socials" />
            {onMessageSeller ? (
              <button
                type="button"
                className="lfb-ib lfb-hd-msg"
                aria-label={messageLabel}
                title={messageLabel}
                onClick={onMessageSeller}
              >
                <LfbIcon name="message" />
                <span className="lfb-hd-msg-lbl">{messageLabel}</span>
              </button>
            ) : null}
            {wishlist.enabled ? (
              <a
                href={buildLfbWishlistHref(homeHref, isPreview)}
                className="lfb-ib"
                aria-label={`View wishlist (${savedCount} ${savedCount === 1 ? "item" : "items"})`}
              >
                <LfbIcon name="heart" />
                {savedCount > 0 ? <span className="lfb-badge">{savedCount}</span> : null}
              </a>
            ) : null}
            <a
              href={cartHref}
              className="lfb-ib"
              aria-label={`View bag (${bagCount} ${bagCount === 1 ? "item" : "items"})`}
            >
              <LfbIcon name="bag" />
              {bagCount > 0 ? <span className="lfb-badge">{bagCount}</span> : null}
            </a>
          </div>
        </div>
      </div>

      {categories.length > 0 ? (
        <nav
          ref={navRef}
          className="lfb-cats"
          aria-label="Categories"
          data-pc-section="header"
          data-editor-section={isPreview ? "header" : undefined}
          {...hdrAttrs}
          onMouseLeave={() => {
            setOpenMegaId(null);
            openedByHoverRef.current = false;
          }}
        >
        <ul>
          <li className="lfb-cat">
            <a
              href={shopHref}
              className="lfb-cat-b"
              style={{ textDecoration: "none" }}
            >
              <span>{shopNavLabel}</span>
            </a>
          </li>
          {categories.map((node) => {
            const hasKids = node.children.length > 0;
            const isOpen = hasKids && openMegaId === node.id;
            const isActive = isNodeActive(node) || isOpen;
            return (
              <li
                key={node.id}
                className="lfb-cat"
                onMouseEnter={() => {
                  if (!hasKids) {
                    setOpenMegaId(null);
                    openedByHoverRef.current = false;
                    return;
                  }
                  if (openMegaId !== node.id) {
                    setOpenMegaId(node.id);
                    openedByHoverRef.current = true;
                  }
                }}
              >
                <button
                  type="button"
                  data-t={node.name}
                  aria-expanded={hasKids ? isOpen : undefined}
                  className={`lfb-cat-b${hasKids ? " has-mega" : ""}${isActive ? " is-open" : ""}`}
                  onClick={() => {
                    if (hasKids) {
                      if (openMegaId === node.id && openedByHoverRef.current) {
                        // Promote hover-open to click-open instead of toggling shut on the same gesture.
                        openedByHoverRef.current = false;
                      } else if (openMegaId === node.id) {
                        setOpenMegaId(null);
                        openedByHoverRef.current = false;
                      } else {
                        setOpenMegaId(node.id);
                        openedByHoverRef.current = false;
                      }
                    } else {
                      setOpenMegaId(null);
                      openedByHoverRef.current = false;
                    }
                    onSelectCategory(node.id.startsWith("sample-") || node.id.startsWith("flat-") ? node.name : node.id);
                  }}
                >
                  <span>{node.name}</span>
                  {hasKids ? <LfbIcon name="chevron-down" /> : null}
                </button>
              </li>
            );
          })}
        </ul>

        {openNode ? (
          <>
            <div className="lfb-mega">
              <div className="lfb-mega-in">
                <h2 className="lfb-mega-h">{openNode.name}</h2>
                <div className="lfb-mega-row">
                  <div className="lfb-mega-l">
                    <ul>
                      {openNode.children.map((kid) => (
                        <li key={kid.id}>
                          <a
                            href="#lfb-arrivals"
                            onClick={() => {
                              setOpenMegaId(null);
                              openedByHoverRef.current = false;
                              onSelectCategory(kid.id.startsWith("sample-") ? kid.name : kid.id);
                            }}
                          >
                            {kid.name}
                          </a>
                        </li>
                      ))}
                    </ul>
                    <a
                      href="#lfb-arrivals"
                      className="lfb-mega-all"
                      onClick={() => {
                        setOpenMegaId(null);
                        openedByHoverRef.current = false;
                        onSelectCategory(openNode.id.startsWith("sample-") ? openNode.name : openNode.id);
                      }}
                    >
                      SHOP ALL {openNode.name.toUpperCase()}
                    </a>
                  </div>
                  {showPromoAd && promoImageUrl ? (
                    <div className="lfb-mega-ad">
                      <img src={promoImageUrl} alt={promoAlt} loading="lazy" decoding="async" />
                      <div>
                        <p>{promoHeading}</p>
                        <a
                          href={promoLink}
                          className="lfb-lk"
                          onClick={() => {
                            setOpenMegaId(null);
                            openedByHoverRef.current = false;
                          }}
                        >
                          {promoLabel}
                        </a>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <div
              className="lfb-mega-scrim"
              onClick={() => {
                setOpenMegaId(null);
                openedByHoverRef.current = false;
              }}
              aria-hidden="true"
            />
          </>
        ) : null}
        </nav>
      ) : null}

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
            <a
              href={shopHref}
              className="lfb-dr-cat"
              onClick={() => setMenuOpen(false)}
            >
              <span>{shopNavLabel}</span>
              <LfbIcon name="chevron-right" />
            </a>
            {categories.map((node, idx) => {
              const hasKids = node.children.length > 0;
              const isFirstWithKids = hasKids && categories.findIndex((c) => c.children.length > 0) === idx;
              if (!hasKids) {
                return (
                  <a
                    key={node.id}
                    href="#lfb-arrivals"
                    className="lfb-dr-cat"
                    onClick={() => {
                      setMenuOpen(false);
                      onSelectCategory(node.id.startsWith("sample-") || node.id.startsWith("flat-") ? node.name : node.id);
                    }}
                  >
                    <span>{node.name}</span>
                    <LfbIcon name="chevron-right" />
                  </a>
                );
              }
              const accOpen = openAccordions.has(node.id);
              return (
                <div key={node.id} className="lfb-dr-group">
                  <button
                    type="button"
                    className="lfb-dr-acc"
                    aria-expanded={accOpen}
                    onClick={() => toggleAccordion(node.id)}
                  >
                    <span>{node.name}</span>
                    <LfbIcon name="chevron-down" />
                  </button>
                  {accOpen ? (
                    <>
                      {node.children.map((kid) => (
                        <a
                          key={kid.id}
                          href="#lfb-arrivals"
                          className="lfb-dr-kid"
                          onClick={() => {
                            setMenuOpen(false);
                            onSelectCategory(kid.id.startsWith("sample-") ? kid.name : kid.id);
                          }}
                        >
                          <span>{kid.name}</span>
                          <LfbIcon name="chevron-right" />
                        </a>
                      ))}
                      <a
                        href="#lfb-arrivals"
                        className="lfb-dr-kid"
                        onClick={() => {
                          setMenuOpen(false);
                          onSelectCategory(node.id.startsWith("sample-") ? node.name : node.id);
                        }}
                      >
                        <span>Shop all {node.name}</span>
                        <LfbIcon name="chevron-right" />
                      </a>
                    </>
                  ) : null}
                  {isFirstWithKids && showPromoAd && promoImageUrl ? (
                    <div className="lfb-dr-ad">
                      <img src={promoImageUrl} alt={promoAlt} loading="lazy" decoding="async" />
                      <div>
                        <p>{promoHeading}</p>
                        <a href={promoLink} className="lfb-lk" onClick={() => setMenuOpen(false)}>
                          {promoLabel}
                        </a>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
            <LaFamousSocials stall={stall} profileSocials={profileSocials} isSample={isSample} className="lfb-dr-socials" />
          </div>
        </div>
      ) : null}
    </header>
  );
}

function socialUrlFromHandle(slug: string, rawHandle: string): string | null {
  const clean = rawHandle.trim().replace(/^@/, "");
  if (!clean) return null;
  if (/^https?:\/\//i.test(rawHandle.trim())) return rawHandle.trim();
  const s = slug.toLowerCase();
  if (s === "instagram") return `https://www.instagram.com/${encodeURIComponent(clean)}`;
  if (s === "tiktok") return `https://www.tiktok.com/@${encodeURIComponent(clean)}`;
  if (s === "x" || s === "twitter") return `https://x.com/${encodeURIComponent(clean)}`;
  if (s === "youtube") return `https://www.youtube.com/@${encodeURIComponent(clean)}`;
  if (s === "facebook") return `https://www.facebook.com/${encodeURIComponent(clean)}`;
  if (s === "pinterest") return `https://www.pinterest.com/${encodeURIComponent(clean)}`;
  if (s === "website") return `https://${clean}`;
  return null;
}

interface ProfileSocialRow {
  slug?: string;
  label?: string;
  handle?: string;
}

function readProfileSocials(raw: unknown): Array<{ slug: string; name: string; url: string; svg: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ slug: string; name: string; url: string; svg: string }> = [];
  for (const row of raw as ProfileSocialRow[]) {
    const slug = typeof row?.slug === "string" ? row.slug.trim().toLowerCase() : "";
    const handle = typeof row?.handle === "string" ? row.handle.trim() : "";
    const url = slug && handle ? socialUrlFromHandle(slug, handle) : null;
    if (!slug || !url) continue;
    out.push({
      slug,
      name: (typeof row?.label === "string" && row.label.trim()) || slug,
      url,
      svg: SAMPLE_SOCIAL_SVGS[slug] ?? SAMPLE_SOCIAL_SVGS.website,
    });
  }
  return out;
}

export function resolveLaFamousInstagramUrl(
  stall: ReturnType<typeof useStall>["stall"],
  profileSocials: unknown
): string {
  const fromStall = stall?.socials?.items.find((i) => i.slug.toLowerCase() === "instagram" && i.url);
  if (fromStall?.url) return fromStall.url;
  const fromProfile = readProfileSocials(profileSocials).find((i) => i.slug === "instagram");
  return fromProfile?.url ?? "";
}

function LaFamousSocials({
  stall,
  profileSocials,
  isSample,
  className,
}: {
  stall: ReturnType<typeof useStall>["stall"];
  profileSocials?: unknown;
  isSample: boolean;
  className: string;
}) {
  if (stall?.socials?.items.length) {
    return (
      <div className={className} aria-label="Social links">
        {stall.socials.items.map((item, i) => (
          <a
            key={`${item.slug}-${i}`}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="lfb-social-link"
            aria-label={`${item.name} (opens in a new tab)`}
            dangerouslySetInnerHTML={{ __html: item.svg }}
          />
        ))}
      </div>
    );
  }
  const profileItems = readProfileSocials(profileSocials);
  if (profileItems.length > 0 && !isSample) {
    return (
      <div className={className} aria-label="Social links">
        {profileItems.map((item, i) => (
          <a
            key={`${item.slug}-${i}`}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="lfb-social-link"
            aria-label={`${item.name} (opens in a new tab)`}
            dangerouslySetInnerHTML={{ __html: item.svg }}
          />
        ))}
      </div>
    );
  }
  if (!isSample) return null;
  const rows = LA_FAMOUS_PRESET.sample.socials ?? [];
  if (rows.length === 0) return null;
  return (
    <div className={className} aria-label="Social links">
      {rows.map((row, i) => (
        <span
          key={`${row.slug}-${i}`}
          className="lfb-social-link"
          title={`${row.label || "Social"} (example)`}
          dangerouslySetInnerHTML={{ __html: SAMPLE_SOCIAL_SVGS[row.slug] ?? SAMPLE_SOCIAL_SVGS.website }}
        />
      ))}
    </div>
  );
}

export function LaFamousFooter({
  logoDark,
  stallName,
  reportLabel,
  productId,
  profileSocials,
  showShare = true,
  shareLabel = "Share this stall",
  shareCopyLabel = "Copy link",
  shareDownloadLabel = "Download QR",
}: {
  logoDark: string;
  stallName: string;
  reportLabel?: string;
  productId?: string;
  profileSocials?: unknown;
  showShare?: boolean;
  shareLabel?: string;
  shareCopyLabel?: string;
  shareDownloadLabel?: string;
}) {
  const { isPreview, isSample, hideBranding, reportLabel: ctxReportLabel, stall, sectionStyle } = useStall();
  const [reportOpen, setReportOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const label = reportLabel || ctxReportLabel || "Report stall";
  const shareLink = stall?.subdomain
    ? `https://${stall.subdomain}.pixeocommerce.com`
    : "https://lafamousboutique.pixeocommerce.com";
  return (
    <footer
      className="lfb-ft"
      data-pc-section="footer"
      data-editor-section={isPreview ? "footer" : undefined}
      {...lfbSectionAttrs(sectionStyle("footer"), "surface")}
    >
      <div className="lfb-ft-in">
        <div className="lfb-ft-top">
          <div className="lfb-ft-brand-col">
            <a href="#top" className="lfb-logo lfb-ft-logo" aria-label={stallName}>
              <img src={logoDark} alt={stallName} />
            </a>
            <LaFamousSocials stall={stall} profileSocials={profileSocials} isSample={isSample} className="lfb-ft-socials" />
          </div>
          {showShare ? (
            <div
              className="lfb-ft-share"
              data-pc-section="share_stall"
              data-editor-section={isPreview ? "share_stall" : undefined}
              {...lfbSectionAttrs(sectionStyle("share_stall"), "surface")}
            >
              <div className="lfb-ft-qr">
                <StallQRCode url={shareLink} alt={`QR code for ${stallName}`} />
              </div>
              <div className="lfb-ft-share-copy">
                <p className="lfb-ft-share-h">{shareLabel}</p>
                <div className="lfb-ft-share-links">
                  <button
                    type="button"
                    className="lfb-ft-link"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareLink).catch(() => {});
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 2000);
                    }}
                  >
                    {copiedLink ? "Copied" : shareCopyLabel}
                  </button>
                  <button
                    type="button"
                    className="lfb-ft-link"
                    onClick={() => downloadStallQR(shareLink, `${stall?.subdomain || "stall"}-qr.png`)}
                  >
                    {shareDownloadLabel}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
        <div className="lfb-ft-legal lfb-ft-bottom">
          <p>
            &copy; {new Date().getFullYear()} {stallName}
            <button
              type="button"
              className="lfb-ft-report"
              onClick={() => setReportOpen(true)}
            >
              {label}
            </button>
          </p>
          {!hideBranding ? (
            <a
              href="https://www.pixeocommerce.com"
              target="_blank"
              rel="noopener noreferrer"
              className="lfb-ft-brand"
            >
              Made with <strong>PixeoCommerce</strong>
            </a>
          ) : null}
        </div>
      </div>
      <StallReportSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        productId={productId}
        title={label}
      />
    </footer>
  );
}
