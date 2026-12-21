"use client";

import React, { useState } from "react";
import Link from "next/link";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { SocialLinks } from "@/components/themes/shared/SocialLinks";

const IMG = "/themes/it-girl";

function parseLinks(raw?: string) {
  return (raw || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, href] = line.split("|").map((p) => p.trim());
      return { label, href: href || "/" };
    });
}

export default function ItGirlFooter() {
  const { store, footerPages, sections, showPlatformBadge, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = store?.name || footerSection.brandName || "It Girl";
  const reverseWordmark =
    footerSection.wordmarkReverse || `${IMG}/footer/it-girl-wordmark-reverse.svg`;
  const paymentText = footerSection.paymentText || "Secure checkout by Stripe";
  const hideBadge = showPlatformBadge === false;

  const linkColumns: { title?: string; links?: string }[] = Array.isArray(footerSection.linkColumns)
    ? footerSection.linkColumns
    : [];

  const effectiveColumns =
    linkColumns.length > 0
      ? linkColumns
      : footerPages.length > 0
      ? [
          {
            title: "Links",
            links: footerPages.map((p) => `${p.title} | /${p.slug}`).join("\n"),
          },
        ]
      : [];

  const customBg = footerSection.sectionStyle?.backgroundColor;
  const customFg = footerSection.sectionStyle?.textColor;
  const footerStyle: React.CSSProperties | undefined =
    customBg || customFg
      ? {
          ...(customBg ? { backgroundColor: customBg } : {}),
          ...(customFg ? { color: customFg } : {}),
        }
      : undefined;

  const footerClass = footerSection.style
    ? `ig-site-footer ig-footer-style-${footerSection.style}`
    : "ig-site-footer";

  return (
    <footer id="footer" className={footerClass} style={footerStyle}>
      <div className="ig-footer-inner">
        <div className="ig-footer-top">
          <div>
            <div className="ig-footer-brand">
              <Link href={getStoreLink("/")}>
                {store?.logo_url ? (
                  <img
                    src={store.logo_url}
                    alt={storeName}
                    className={STOREFRONT_LOGO_FOOTER_CLASSES}
                  />
                ) : isPreview ? (
                  <img
                    src={reverseWordmark}
                    alt={storeName}
                    data-editor-field="wordmarkReverse"
                    className="ig-footer-wordmark"
                  />
                ) : (
                  <span className="ig-footer-wordmark-text">{storeName}</span>
                )}
              </Link>
            </div>
            {footerSection.brandDescription && (
              <p
                className="ig-footer-desc"
                data-editor-field={isPreview ? "brandDescription" : undefined}
              >
                {footerSection.brandDescription}
              </p>
            )}
            {footerSection.showSocialLinks !== false && (
              <div className="ig-footer-socials">
                <SocialLinks links={store?.social_links} />
              </div>
            )}
          </div>

          {effectiveColumns.map((col, idx) => {
            const links = parseLinks(col.links);
            const isOpen = openIdx === idx;
            return (
              <div
                key={idx}
                className="ig-footer-col"
                data-editor-block={isPreview ? String(idx) : undefined}
              >
                <button
                  type="button"
                  className="ig-footer-col-toggle"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                >
                  <span data-editor-field={isPreview ? "title" : undefined}>{col.title}</span>
                  <img
                    src={`${IMG}/icons/plus.svg`}
                    alt=""
                    className="ig-footer-col-plus"
                    width={16}
                    height={16}
                  />
                </button>
                <ul className={`ig-footer-col-links${isOpen ? " is-open" : ""}`}>
                  {links.map((l, j) => (
                    <li key={j}>
                      <Link
                        href={l.href.startsWith("http") ? l.href : getStoreLink(l.href)}
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="ig-footer-bottom">
          <span data-editor-field={isPreview ? "paymentText" : undefined}>{paymentText}</span>
          {footerSection.copyrightText && (
            <span data-editor-field={isPreview ? "copyrightText" : undefined}>
              {footerSection.copyrightText}
            </span>
          )}
          {!hideBadge && (
            <a
              className="ig-footer-credit"
              href="https://pixeocommerce.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              Made with PixeoCommerce
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
