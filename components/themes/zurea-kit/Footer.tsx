"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useNewsletterSignup } from "@/components/themes/shared/useNewsletterSignup";
import { listSocialLinks } from "@/lib/social/links";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import Icon from "./icons";

export default function ZureaFooter() {
  const s = useKitSection("footer");
  const { store, isPreview, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();

  const brandName = str(s.brandName).trim() || str(store?.name) || "ZUREA";
  const logoUrl = str(s.logoUrl).trim();
  const hidden = s.enabled === false;
  const social = s.showSocials !== false ? listSocialLinks(store?.social_links) : [];
  const copyright = str(s.copyrightText) || `© ${brandName}`;

  const newsletter = useNewsletterSignup({
    storeId: store?.id ?? null,
    subdomain: store?.subdomain ?? null,
    isPreview,
    consentText: str(s.consentText),
  });

  if (hidden && showPlatformBadge === false) return null;

  const mapLinks = (raw: unknown) =>
    list(raw)
      .filter((row) => str(row.label).trim() && (isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs)))
      .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink) }))
      .filter((row) => row.href);

  const col1 = mapLinks(s.col1Links);
  const col2 = mapLinks(s.col2Links);

  return (
    <footer className="zu-site-footer" data-editor-section={isPreview ? "footer" : undefined}>
      <div className="zu-footer-inner">
        {!hidden ? (
          <>
            <div className="zu-footer-brand">
              <Link className="zu-footer-wordmark" href={getStoreLink("/")} aria-label={`${brandName} home`}>
                {logoUrl ? <img src={logoUrl} alt={brandName} className="zu-footer-logo-img" /> : <span {...editable(isPreview, "brandName")}>{brandName}</span>}
              </Link>
            </div>

            <div className="zu-footer-grid">
              <div className="zu-footer-col">
                <h2 {...editable(isPreview, "col1Heading")}>{str(s.col1Heading, "SHOP")}</h2>
                <ul>
                  {col1.map((row, i) => (
                    <li key={`${row.label}-${i}`}>
                      <Link href={row.href}>{row.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="zu-footer-col">
                <h2 {...editable(isPreview, "col2Heading")}>{str(s.col2Heading, "HELP")}</h2>
                <ul>
                  {col2.map((row, i) => (
                    <li key={`${row.label}-${i}`}>
                      <Link href={row.href}>{row.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>

              {s.showNewsletter !== false ? (
                <div className="zu-footer-newsletter">
                  <h2 {...editable(isPreview, "newsletterHeading")}>{str(s.newsletterHeading, "NEWSLETTER")}</h2>
                  <p {...editable(isPreview, "newsletterText")}>{str(s.newsletterText, "Sign up for collection updates.")}</p>
                  <form className="zu-news-form" onSubmit={newsletter.handleSubmit} noValidate>
                    <input {...newsletter.honeypotProps} />
                    <input
                      className="zu-news-input"
                      type="email"
                      name="email"
                      autoComplete="email"
                      value={newsletter.email}
                      onChange={(e) => {
                        newsletter.setEmail(e.target.value);
                      }}
                      placeholder={str(s.newsletterPlaceholder, "Email address")}
                      aria-label={str(s.newsletterPlaceholder, "Email address")}
                    />
                    <button type="submit" className="zu-btn-primary zu-news-submit" disabled={newsletter.submitting}>
                      {newsletter.submitting ? "..." : str(s.newsletterButton, "SIGN UP")}
                    </button>
                  </form>
                  {str(s.consentText) ? <p className="zu-news-consent">{str(s.consentText)}</p> : null}
                  {newsletter.message ? (
                    <p
                      className={`zu-news-feedback${newsletter.status === "error" || newsletter.status === "full" ? " is-error" : ""}`}
                      role="status"
                      aria-live="polite"
                    >
                      {newsletter.message}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        <div className="zu-footer-bottom">
          <div className="zu-footer-meta">
            <span {...editable(isPreview, "copyrightText")}>{copyright}</span>
            {showPlatformBadge !== false ? (
              <a className="zu-made-with" href="https://pixeocommerce.com" target="_blank" rel="noopener noreferrer">
                Made with PixeoCommerce
              </a>
            ) : null}
          </div>
          {social.length > 0 ? (
            <div className="zu-footer-socials">
              {social.map((entry) => (
                <a key={entry.platform} className="zu-social-btn" {...socialLinkProps(entry.platform, entry.label, entry.href)}>
                  {entry.platform === "instagram" ? (
                    <Icon name="instagram" size={18} />
                  ) : entry.platform === "pinterest" ? (
                    <Icon name="pinterest" size={18} />
                  ) : (
                    <SocialIcon platform={entry.platform} />
                  )}
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
