"use client";

/** News sign-up, links, social icons, copyright and the large name across the bottom. */
import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { SectionColourScope } from "@/components/themes/shared/SectionColourScope";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { listSocialLinks } from "@/lib/social/links";
import { planHasBlog } from "@/lib/blog/plan";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import {
  DEFAULT_NEWSLETTER_CONSENT,
  useNewsletterSignup,
} from "@/components/themes/shared/useNewsletterSignup";

function News() {
  const s = useKitSection("newsletter");
  const { store, subdomain, isPreview } = useStorefront();
  const form = resolveNewsletterFormConfig(s, Boolean(isPreview));
  const consentText = str(s.consentText).trim() || DEFAULT_NEWSLETTER_CONSENT;
  const signup = useNewsletterSignup({
    storeId: store?.id ?? null,
    subdomain: subdomain ?? null,
    isPreview: Boolean(isPreview),
    action: form.action,
    fieldName: form.fieldName,
    consentText,
  });
  if (!s.type || s.enabled === false) return null;
  if (!form.visible) return null;
  const label = str(s.buttonLabel) || "Sign up";
  const hint = str(s.placeholder);

  return (
    <SectionColourScope section={s}>
      <div className="sb-news" data-editor-section={isPreview ? String(s.id) : undefined}>
      <h2 className="pc-heading" {...editable(isPreview, "heading")}>
        {str(s.heading)}
      </h2>
      {str(s.subheading) ? <p {...editable(isPreview, "subheading")}>{str(s.subheading)}</p> : null}
      <form noValidate onSubmit={signup.handleSubmit}>
        <input {...signup.honeypotProps} />
        <input
          type="email"
          name={form.fieldName}
          required
          value={signup.email}
          onChange={(e) => signup.setEmail(e.target.value)}
          placeholder={hint}
          aria-label={hint || label}
          autoComplete="email"
        />
        <button type="submit" disabled={signup.submitting} aria-label={label}>
          <ArrowRight aria-hidden="true" />
        </button>
      </form>
      <p className="sb-news-status" style={{ opacity: 0.75 }}>{consentText}</p>
      <p className="sb-news-status" role="status">
        {signup.message}
      </p>
      </div>
    </SectionColourScope>
  );
}

/**
 * The large name across the bottom. A name of 6 letters or more fills the width; a longer one
 * scales down evenly instead of being squeezed. A short name keeps its own shape, from the left.
 */
function Wordmark({ name }: { name: string }) {
  const text = name.toUpperCase();
  const chars = Array.from(text.trim()).length;
  const fill = chars >= 6;
  // About 0.7 of the font size per letter in the heading font.
  const width = fill ? Math.max(1000, Math.round(chars * 92)) : 1000;
  return (
    <svg className="sb-wordmark" viewBox={`0 0 ${width} 132`} aria-hidden="true">
      <text x="0" y="122" {...(fill ? { textLength: width, lengthAdjust: "spacingAndGlyphs" } : {})}>
        {text}
      </text>
    </svg>
  );
}

export default function Footer() {
  const s = useKitSection("footer");
  const { store, footerPages = [], isPreview, isSiteMode, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();

  const name = str(s.brandName) || str(store?.name);
  const hidden = s.enabled === false;
  const minimal = hidden || s.style === "minimal";
  const copyright = str(s.copyrightText) || (name ? `© ${name}` : "");
  // Links to the blog only show where the plan has one.
  const blog = store?.current_plan_name ? planHasBlog(store.current_plan_name) : Boolean(isPreview);

  const typed = list(s.links)
    .filter((row) => str(row.label).trim() && (blog || !/^\/blog(\/|$)/.test(str(row.link).trim())))
    // A link to a page that is not published would be a 404 for visitors.
    .filter((row) => isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs))
    .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink), newTab: false }))
    .filter((row) => row.href);
  // With no links typed, the pages from the owner's footer menu show.
  const menuLinks = list(s.links).length
    ? typed
    : footerPages.map((page) => {
        const link = resolveNavPageLink(page, getStoreLink);
        return { label: page.title, href: link.href, newTab: link.openInNewTab };
      });
  // A new shop with no footer menu yet still links to the catalogue, so the column is never empty.
  const links = menuLinks.length || isSiteMode
    ? menuLinks
    : [{ label: "Catalog", href: getStoreLink("/collections/all"), newTab: false }];
  const social = listSocialLinks(store?.social_links);
  // The privacy link sits apart, beside the social icons, on wide screens.
  const isLegal = (href: string) => /\/privacy/i.test(href);
  const legal = links.filter((row) => isLegal(row.href));

  // A hidden footer still carries the platform line where the plan requires it.
  if (hidden && showPlatformBadge === false) return null;

  return (
    <footer className="sb-footer">
      {!minimal ? (
        <div className="sb-footer-top">
          <News />
          <ul className="sb-footer-links">
            {links.map((row, i) => (
              <li key={`${row.label}-${i}`} data-legal={isLegal(row.href) || undefined}>
                <Link href={row.href} {...(row.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                  {row.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="sb-footer-side">
        {!minimal && legal.length > 0 ? (
          <div className="sb-footer-legal">
            {legal.map((row) => (
              <Link key={row.href} href={row.href} {...(row.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {row.label}
              </Link>
            ))}
          </div>
        ) : null}
        {!minimal && social.length > 0 ? (
          <ul className="sb-social">
            {social.map(({ platform, label, href }) => (
              <li key={platform}>
                <a {...socialLinkProps(platform, label, href)}>
                  <SocialIcon platform={platform} />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        {!hidden ? <p {...editable(isPreview, "copyrightText")}>{copyright}</p> : null}
        {showPlatformBadge !== false ? (
          <p className="sb-badge">
            <a
              href="https://www.pixeocommerce.com"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" }}
            >
              Built with PixeoCommerce
            </a>
          </p>
        ) : null}
      </div>
      {!minimal && s.showWordmark !== false && name ? (
        <Wordmark name={name} />
      ) : null}
    </footer>
  );
}
