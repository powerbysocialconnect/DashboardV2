"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { SectionColourScope } from "@/components/themes/shared/SectionColourScope";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { planHasBlog } from "@/lib/blog/plan";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { listSocialLinks } from "@/lib/social/links";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import {
  DEFAULT_NEWSLETTER_CONSENT,
  useNewsletterSignup,
} from "@/components/themes/shared/useNewsletterSignup";

export default function KerblineFooter() {
  const s = useKitSection("footer");
  const news = useKitSection("newsletter");
  const { store, subdomain, footerPages = [], isPreview, showPlatformBadge, settings } = useStorefront();
  const getStoreLink = useStoreLink();

  const name = str(s.brandName) || str(store?.name) || "KERBLINE";
  const hidden = s.enabled === false;
  const blog = store?.current_plan_name ? planHasBlog(store.current_plan_name) : Boolean(isPreview);
  const typed = list(s.quickLinks)
    .filter((row) => str(row.label).trim() && (blog || !/^\/blog(\/|$)/.test(str(row.link).trim())))
    .filter((row) => isPreview || !isUnpublishedPageLink(row.link, settings?.publishedPageSlugs))
    .map((row) => ({ label: str(row.label), href: kitHref(row.link, getStoreLink), newTab: false }))
    .filter((row) => row.href);

  const allLinks = typed.length
    ? typed
    : footerPages.map((page) => {
        const link = resolveNavPageLink(page, getStoreLink);
        return { label: page.title, href: link.href, newTab: Boolean(link.openInNewTab) };
      });
  const privacyIdx = allLinks.findIndex((l) => /privacy/i.test(l.label));
  const privacyLink = privacyIdx >= 0 ? allLinks[privacyIdx] : null;
  const mainLinks = privacyIdx >= 0 ? allLinks.filter((_, i) => i !== privacyIdx) : allLinks;

  const social = listSocialLinks(store?.social_links);
  const copyright = str(s.copyrightText) || `© ${name}`;
  const form = resolveNewsletterFormConfig(news, Boolean(isPreview));
  const consentText = str(news.consentText).trim() || DEFAULT_NEWSLETTER_CONSENT;
  const signup = useNewsletterSignup({
    storeId: store?.id ?? null,
    subdomain: subdomain ?? null,
    isPreview: Boolean(isPreview),
    action: form.action,
    fieldName: form.fieldName,
    consentText,
  });

  if (hidden && showPlatformBadge === false) return null;

  return (
    <footer className="kl-footer">
      {!hidden ? (
        <div className="kl-wrap">
          <div className="kl-footer-top">
            {news.enabled !== false && form.visible ? (
              <SectionColourScope section={news}>
                <div data-editor-section={isPreview ? "newsletter" : undefined}>
                {str(news.heading) ? (
                  <h2 className="kl-display kl-footer-title" {...editable(isPreview, "heading")}>
                    {str(news.heading)}
                  </h2>
                ) : null}
                {str(news.subheading) ? (
                  <p className="kl-footer-sub" {...editable(isPreview, "subheading")}>
                    {str(news.subheading)}
                  </p>
                ) : null}
                <form className="kl-news-form" noValidate onSubmit={signup.handleSubmit}>
                  <input {...signup.honeypotProps} />
                  <input
                    type="email"
                    name={form.fieldName}
                    required
                    value={signup.email}
                    onChange={(e) => signup.setEmail(e.target.value)}
                    placeholder={str(news.emailPlaceholder) || "Email address"}
                    aria-label={str(news.emailPlaceholder) || "Email address"}
                  />
                  <button type="submit" disabled={signup.submitting} aria-label={str(news.buttonLabel) || "Subscribe"}>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </form>
                <p className="kl-news-msg" style={{ opacity: 0.75 }}>{consentText}</p>
                {signup.message ? <p className="kl-news-msg" role="status">{signup.message}</p> : null}
                </div>
              </SectionColourScope>
            ) : (
              <div />
            )}

            <nav className="kl-footer-links" aria-label="Footer">
              {mainLinks.map((link, i) => (
                <Link key={`${link.label}-${i}`} href={link.href} {...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                  {link.label}
                </Link>
              ))}
              {privacyLink ? (
                <Link
                  className="kl-footer-pp"
                  href={privacyLink.href}
                  {...(privacyLink.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {privacyLink.label}
                </Link>
              ) : null}
            </nav>

            <div className="kl-footer-right">
              {privacyLink ? (
                <Link
                  className="kl-footer-pp-desk"
                  href={privacyLink.href}
                  {...(privacyLink.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {privacyLink.label}
                </Link>
              ) : null}
              {social.length > 0 ? (
                <ul className="kl-social">
                  {social.map((l) => (
                    <li key={l.platform}>
                      <a {...socialLinkProps(l.platform, l.label, l.href)}>
                        <SocialIcon platform={l.platform} />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="kl-footer-copy" {...editable(isPreview, "copyrightText")}>
                {copyright}
              </p>
              {showPlatformBadge !== false ? (
                <a className="kl-footer-copy kl-footer-platform" href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
                  Built with PixeoCommerce
                </a>
              ) : null}
            </div>
          </div>

          <p
            className="kl-footer-wordmark"
            style={{ ["--kl-chars" as string]: Math.max(String(name).trim().length, 4) }}
            {...editable(isPreview, "brandName")}
          >
            {name}
          </p>
        </div>
      ) : (
        <div className="kl-wrap">
          {showPlatformBadge !== false ? (
            <a className="kl-footer-copy" href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
              Built with PixeoCommerce
            </a>
          ) : null}
        </div>
      )}
    </footer>
  );
}
