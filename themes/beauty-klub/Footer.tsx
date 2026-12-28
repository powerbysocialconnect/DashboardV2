"use client";

import React from "react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { SocialLinks } from "@/components/themes/shared/SocialLinks";
import { listSocialLinks } from "@/lib/social/links";
import { isSamplePlaceholder } from "@/lib/themes/samplePageLinks";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import {
  DEFAULT_NEWSLETTER_CONSENT,
  useNewsletterSignup,
} from "@/components/themes/shared/useNewsletterSignup";
import { Icon, Monogram, Wordmark, csv, cssVars, list, str, useBkLink, useBkSection, useBrand } from "./shared";

/** The demo's sample city list; the picker changes nothing in the shop, so it stays demo-only. */
const SAMPLE_CITIES = "London,Manchester,Edinburgh";

/**
 * F4: newsletter. Saves to the owner's PixeoCommerce Subscribers list, and optionally
 * forwards to the owner's external sign-up form URL (Mailchimp, Klaviyo, ...).
 */
function Newsletter({ s, isPreview }: { s: Record<string, any>; isPreview: boolean }) {
  const { store, subdomain } = useStorefront();
  const form = resolveNewsletterFormConfig(
    { newsletterAction: s.newsletterAction, newsletterFieldName: s.newsletterFieldName },
    isPreview
  );
  const consentText = str(s.newsletterConsent).trim() || DEFAULT_NEWSLETTER_CONSENT;
  const signup = useNewsletterSignup({
    storeId: store?.id ?? null,
    subdomain: subdomain ?? null,
    isPreview,
    action: form.action,
    fieldName: form.fieldName,
    consentText,
    previewMessage: str(s.newsletterPreviewText) || undefined,
    invalidEmailMessage: str(s.newsletterInvalid) || undefined,
  });
  const bc = buttonColourProps(s, "newsletterButton", "second", { bg: "var(--pc-bg)", fg: "var(--pc-text)" });
  return (
    <form noValidate onSubmit={signup.handleSubmit}>
      <input {...signup.honeypotProps} />
      <label className="bk-sr-only" htmlFor="bk-news-email">
        {str(s.emailLabel)}
      </label>
      <input
        id="bk-news-email"
        type="email"
        name={form.fieldName}
        value={signup.email}
        onChange={(e) => signup.setEmail(e.target.value)}
        placeholder={str(s.newsletterPlaceholder)}
        required
      />
      <button type="submit" disabled={signup.submitting} className={`bk-white-button ${bc.className}`} style={bc.style}>
        <span data-editor-field={isPreview ? "newsletterButton" : undefined}>{str(s.newsletterButton)}</span>
      </button>
      <p className="bk-news-status" role="status">
        {signup.message}
      </p>
    </form>
  );
}

/** G6 / F1-F4: pink footer with menus, newsletter, legal line and giant wordmark. */
export default function BeautyKlubFooter() {
  const s = useBkSection("footer");
  const header = useBkSection("header");
  const { store, isPreview, footerPages = [], showPlatformBadge } = useStorefront();
  // Same rule as every theme: shown unless the plan allows removal and the owner hid it.
  const hideBadge = showPlatformBadge === false;
  const getStoreLink = useStoreLink();
  // The public demo shows what a new store shows; only the editor preview keeps the samples.
  const live = !isPreview || store?.isShowcase === true;
  // Sample "/#footer" links open the store's page of the same name once it exists. On a
  // live store a link that leads nowhere is left out (null).
  const link = useBkLink();
  const pickLinks = (value: unknown) =>
    list(value)
      .filter((l) => str(l.label))
      .map((l) => ({ label: str(l.label), url: link(l) }))
      .filter((l): l is { label: string; url: string } => Boolean(l.url));
  // Without a sign-up form URL the live newsletter still shows; a submit only says
  // sign-ups open soon (newsletterClosedText), so nothing is faked.
  const newsletterOn = s.showNewsletter === true;
  const appUrl = str(s.appUrl).trim();
  const appHref = appUrl ? link({ url: appUrl }) : null;
  // Live store: the app card only shows with a real link (the demo keeps the sample card).
  const appOn = s.showApp === true && Boolean(str(s.appText).trim()) && (!live || Boolean(appHref));
  // Store social links (Theme & Design > social) first. The section's links add to them;
  // its sample links (still on "/#footer") only show in the demo while the store has none of its own.
  // The owner's own networks show as icons; the section's text links follow them.
  const storeSocial = listSocialLinks(store?.social_links);
  const socials = [
    ...list(s.socialLinks)
      .filter((l) => str(l.label) && !storeSocial.some((x) => x.label.toLowerCase() === str(l.label).trim().toLowerCase()))
      .filter((l) => storeSocial.length === 0 || !isSamplePlaceholder(l.url))
      .map((l) => ({ label: str(l.label), url: link(l), external: false }))
      .filter((l): l is { label: string; url: string; external: boolean } => Boolean(l.url)),
  ];
  const style = str(s.style, "full");
  // A column whose links all lead nowhere is dropped on a live store; the grid reflows.
  const sectionMenus: Array<{ title: unknown; titleKey?: string; links: Array<{ label: string; url: string; openInNewTab?: boolean }> }> = [
    { title: s.menu1Title, titleKey: "menu1Title", links: pickLinks(s.menu1Links) },
    { title: s.menu2Title, titleKey: "menu2Title", links: pickLinks(s.menu2Links) },
    { title: s.menu3Title, titleKey: "menu3Title", links: pickLinks(s.menu3Links) },
  ].filter((m) => (live ? m.links.length > 0 : str(m.title) || m.links.length > 0));

  const ownerFooterLinks =
    live && footerPages.length > 0
      ? footerPages.map((p) => {
          const resolved = resolveNavPageLink(p, getStoreLink);
          return { label: p.title, url: resolved.href, openInNewTab: resolved.openInNewTab };
        })
      : [];

  const menus =
    ownerFooterLinks.length > 0
      ? [{ title: str(s.menu1Title) || "Links", titleKey: "menu1Title", links: ownerFooterLinks }, ...sectionMenus.slice(1)]
      : sectionMenus;
  const lines = str(s.brandDescription).split("\n").filter(Boolean);
  // The city picker changes nothing in the shop, so the sample list stays demo-only.
  const cities = live && csv(s.cityOptions).join(",") === SAMPLE_CITIES ? [] : csv(s.cityOptions);
  const brand = useBrand();
  const brandName = brand.name || str(s.brandName);
  const [m1, m2] = brand.initials(header.monogramFirst, header.monogramSecond);
  const giantMark = brand.wordmark(s.wordmarkText);
  const newsletterHeading = str(s.newsletterHeading) || (brand.name ? `Get ${brand.name} news` : "Get our news");
  const legal = pickLinks(s.legalLinks);
  const newsCol = newsletterOn || appOn;
  // Desktop columns follow what is left: menus, then the wider newsletter column.
  const colCount = menus.length + (newsCol ? 1 : 0);
  const gridCols = [...menus.map((_, i) => (i === 2 ? "1.2fr" : "1fr")), ...(newsCol ? ["1.7fr"] : [])].join(" ");
  const cityOn = s.showCity !== false && cities.length > 0;
  const copyright = str(s.copyrightText) || (brand.name ? `© ${brand.name}` : "");

  return (
    <footer
      id={str(s.anchorId).replace(/^#/, "") || undefined}
      className="bk-footer"
      data-style={style}
      style={cssVars({ "--bk-footer-bg": s.sectionStyle?.backgroundColor || s.bgColor, "--bk-footer-text": s.sectionStyle?.textColor || s.textColor, "--bk-footer-mark": s.wordmarkColor })}
    >
      <div className="bk-container bk-footer-body">
        {brandName || lines.length ? (
          <div className="bk-footer-intro">
            {brandName ? <h2>{brandName}</h2> : null}
            {lines.length ? (
              <p data-editor-field={isPreview ? "brandDescription" : undefined}>
                {lines.map((line, i) => (
                  <React.Fragment key={i}>
                    {i > 0 ? (
                      <>
                        {" "}
                        <br />
                      </>
                    ) : null}
                    {line}
                  </React.Fragment>
                ))}
              </p>
            ) : null}
          </div>
        ) : null}

        {style !== "minimal" && colCount > 0 ? (
          <div
            className="bk-footer-grid"
            data-cols={colCount}
            style={cssVars({ "--bk-foot-cols": gridCols, "--bk-foot-n": colCount })}
          >
            {menus.map((m, i) => (
              <section key={i}>
                {m.title ? <h3 data-editor-field={isPreview && m.titleKey ? m.titleKey : undefined}>{str(m.title)}</h3> : null}
                {m.links.map((l, j) => (
                  <a
                    key={`${l.label}-${j}`}
                    href={l.url}
                    target={l.openInNewTab ? "_blank" : undefined}
                    rel={l.openInNewTab ? "noopener noreferrer" : undefined}
                  >
                    {l.label}
                  </a>
                ))}
              </section>
            ))}
            {newsCol ? (
              <section className="bk-newsletter">
                {newsletterOn ? (
                  <>
                    <h3 data-editor-field={isPreview ? "newsletterHeading" : undefined}>{newsletterHeading}</h3>
                    <Newsletter s={s} isPreview={Boolean(isPreview)} />
                    <small data-editor-field={isPreview ? "newsletterConsent" : undefined}>
                      {str(s.newsletterConsent).trim() || DEFAULT_NEWSLETTER_CONSENT}
                    </small>
                  </>
                ) : null}
                {appOn ? (
                  appHref ? (
                    <a className="bk-app-card" href={appHref}>
                      <Monogram first={m1} second={m2} />
                      <span data-editor-field={isPreview ? "appText" : undefined}>{str(s.appText)}</span>
                    </a>
                  ) : (
                    <div className="bk-app-card">
                      <Monogram first={m1} second={m2} />
                      <span data-editor-field={isPreview ? "appText" : undefined}>{str(s.appText)}</span>
                    </div>
                  )
                ) : null}
              </section>
            ) : null}
          </div>
        ) : null}

        {legal.length || cityOn ? (
        <div className="bk-footer-line">
          <div>
            {legal.map((l, i) => (
              <a key={`${l.label}-${i}`} href={l.url}>
                {l.label}
              </a>
            ))}
          </div>
          {cityOn ? (
            <label className="bk-city">
              {str(s.cityLabel)}{" "}
              <span className="bk-select-wrap">
                <select aria-label={str(s.cityLabel) || undefined}>
                  {cities.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <Icon name="down" />
              </span>
            </label>
          ) : null}
        </div>
        ) : null}
        {copyright || socials.length || storeSocial.length || !hideBadge ? (
        <div className="bk-footer-line bk-bottom">
          <span className="bk-copy">
            {copyright ? <span>{copyright}</span> : null}
            {!hideBadge && (
              <a
                href="https://www.pixeocommerce.com"
                target="_blank"
                rel="noopener noreferrer"
                className="bk-built-with"
              >
                Built with PixeoCommerce
              </a>
            )}
          </span>
          <div className="bk-social">
            <SocialLinks links={store?.social_links} className="bk-social-icons" iconClassName="w-[18px] h-[18px]" />
            {socials.map((l, i) => (
              <a
                key={`${l.label}-${i}`}
                href={l.url}
                {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                {l.label}
              </a>
            ))}
          </div>
        </div>
        ) : null}
      </div>
      {s.showWordmark !== false && giantMark ? (
        <div className="bk-footer-mark" aria-hidden="true">
          <Wordmark text={giantMark} />
        </div>
      ) : null}
    </footer>
  );
}
