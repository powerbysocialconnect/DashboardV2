"use client";

/** The footer. On the home page it is drawn inside the routine block, elsewhere under the page. */
import React, { useContext, useEffect } from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import { useNewsletterSignup } from "@/components/themes/shared/useNewsletterSignup";
import { listSocialLinks } from "@/lib/social/links";
import { SocialIcon, socialLinkProps } from "@/components/themes/shared/SocialLinks";
import { EmbeddedFooterContext, say, useLiveLink, useStoreName } from "./shared";

const ICONS = "/themes/dewe-skin/footer";
const OWN_ICONS = ["instagram", "tiktok", "pinterest"] as const;

export default function DeweFooter({ embedded = false }: { embedded?: boolean }) {
  const inside = useContext(EmbeddedFooterContext);
  const s = useKitSection("footer");
  const cards = useKitSection("product_cards");
  const { store, isPreview, showPlatformBadge, settings, subdomain } = useStorefront();
  const getStoreLink = useStoreLink();
  const name = useStoreName();
  const live = useLiveLink();
  const sampleSmallPrint = useKitDefault("footer", "copyrightText");

  const config = resolveNewsletterFormConfig({ newsletterAction: s.newsletterAction, newsletterFieldName: s.newsletterFieldName }, Boolean(isPreview));
  const signup = useNewsletterSignup({
    storeId: store?.id,
    subdomain,
    isPreview,
    action: config.action,
    fieldName: config.fieldName,
    consentText: str(s.consentText),
    previewMessage: str(cards.signupNote) || undefined,
  });
  useEffect(() => {
    if (signup.message) say(signup.message);
  }, [signup.message]);

  const hidden = s.enabled === false;
  if (!embedded && inside) return null;
  if (hidden && showPlatformBadge === false) return null;

  /** A link with no page yet: shown in the preview so the owner can see it, left off a live shop. */
  const item = (label: string, link: unknown, key: string) => {
    if (!live(link)) return null;
    const href = kitHref(link, getStoreLink);
    if (!href) {
      return isPreview ? (
        <button key={key} type="button" onClick={() => say(str(s.emptyLinkText).split("{page}").join(label))}>
          {label}
        </button>
      ) : null;
    }
    if (!isPreview && isUnpublishedPageLink(link, settings?.publishedPageSlugs)) return null;
    return href.startsWith("/") ? (
      <Link key={key} href={href}>{label}</Link>
    ) : (
      <a key={key} href={href}>{label}</a>
    );
  };

  const columns = [
    { n: 1, title: s.col1Title, rows: s.col1Links },
    { n: 2, title: s.col2Title, rows: s.col2Links },
    { n: 3, title: s.col3Title, rows: s.col3Links },
  ].map(({ n, title, rows }) => ({
    n,
    title: str(title).trim(),
    links: list(rows)
      .filter((row) => str(row.label).trim())
      .map((row, i) => item(str(row.label), row.link, `${n}-${i}`))
      .filter(Boolean),
  })).filter((col) => col.title && col.links.length > 0);

  const social = listSocialLinks(store?.social_links);
  const copyright = str(s.copyrightText) || (name ? `© ${new Date().getFullYear()} ${name}` : "");
  const sampleCopyright = copyright === sampleSmallPrint && name && !isPreview ? copyright.replace(/DEWÉ SKIN/g, name) : copyright;
  const badge = showPlatformBadge !== false ? (
    <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">Made with PixeoCommerce</a>
  ) : null;

  const legalLinks = [item(str(s.privacyLabel), s.privacyLink, "privacy"), item(str(s.termsLabel), s.termsLink, "terms")].filter(Boolean);

  const news = !hidden && s.showNewsletter !== false ? (
    <form
      className="news"
      noValidate
      onSubmit={(event) => {
        const input = event.currentTarget.elements.namedItem("email") as HTMLInputElement;
        if (!input.value.trim() || !input.checkValidity()) {
          event.preventDefault();
          say(str(s.invalidEmailText));
          input.focus();
          return;
        }
        signup.handleSubmit(event);
      }}
    >
      <h2 {...editable(isPreview, "newsHeading")}>{str(s.newsHeading)}</h2>
      <p {...editable(isPreview, "newsText")}>{str(s.newsText)}</p>
      <div className="news-row">
        <input type="email" name="email" autoComplete="email" value={signup.email} onChange={(e) => signup.setEmail(e.target.value)} placeholder={str(s.placeholder)} aria-label={str(s.emailLabel)} />
        <button type="submit" className="btn fill" disabled={signup.submitting}>
          <span {...editable(isPreview, "buttonLabel")}>{str(s.buttonLabel)}</span>
        </button>
      </div>
      <input {...signup.honeypotProps} />
      {str(s.consentText).trim() ? <p className="consent">{str(s.consentText)}</p> : null}
    </form>
  ) : null;

  const body = (
    <>
      {news}
      <div className="foot-links">
        {!hidden ? (
          <div className="cols">
            {columns.map((col) => (
              <div key={col.n}>
                <h3 {...editable(isPreview, `col${col.n}Title`)}>{col.title}</h3>
                {col.links}
              </div>
            ))}
          </div>
        ) : null}
        {!hidden && s.showSocial !== false && (social.length > 0 || isPreview) ? (
          <div className="social">
            {social.length > 0
              ? social.map((l) => (
                  <a key={l.platform} {...socialLinkProps(l.platform, l.label, l.href)}>
                    {(OWN_ICONS as readonly string[]).includes(l.platform) ? <img src={`${ICONS}/${l.platform}.svg`} alt="" /> : <SocialIcon platform={l.platform} className="net" />}
                  </a>
                ))
              : OWN_ICONS.map((platform) => (
                  <button key={platform} type="button" aria-label={platform} onClick={() => say(str(s.emptyLinkText).split("{page}").join(platform))}>
                    <img src={`${ICONS}/${platform}.svg`} alt="" />
                  </button>
                ))}
          </div>
        ) : null}
        <div className="legal">
          {!hidden && sampleCopyright ? <span {...editable(isPreview, "copyrightText")}>{sampleCopyright}</span> : null}
          {!hidden && legalLinks.length > 0 ? (
            <span>{legalLinks.flatMap((node, i) => (i ? [" / ", node] : [node]))}</span>
          ) : null}
          {badge ? <span className="made">{badge}</span> : null}
        </div>
      </div>
    </>
  );

  return (
    <footer className="foot" data-editor-section={isPreview ? "footer" : undefined}>
      {embedded ? body : <div className="wrap">{body}</div>}
    </footer>
  );
}
