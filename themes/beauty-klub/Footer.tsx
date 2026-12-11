"use client";

import React, { useState } from "react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { listSocialLinks } from "@/lib/social/links";
import { Icon, Monogram, Wordmark, csv, cssVars, list, str, useBkHref, useBkSection, useBrand } from "./shared";

/**
 * F4: newsletter. Posts the address to the merchant's own sign-up form URL
 * (Mailchimp, Klaviyo, ...). Without a URL the form is not shown on a live store,
 * and the theme never claims a sign-up it did not make.
 */
function Newsletter({ s, isPreview }: { s: Record<string, any>; isPreview: boolean }) {
  const [status, setStatus] = useState("");
  const action = str(s.newsletterAction).trim();
  return (
    <form
      noValidate
      method="post"
      action={action || undefined}
      target={action ? "_blank" : undefined}
      onSubmit={(e) => {
        const input = e.currentTarget.querySelector<HTMLInputElement>("input[type=email]");
        if (!input?.value || !input.checkValidity()) {
          e.preventDefault();
          setStatus(str(s.newsletterInvalid));
          return;
        }
        if (isPreview || !action) {
          e.preventDefault();
          setStatus(str(s.newsletterPreviewText));
          return;
        }
        setStatus("");
      }}
    >
      <label className="bk-sr-only" htmlFor="bk-news-email">
        {str(s.emailLabel)}
      </label>
      <input
        id="bk-news-email"
        type="email"
        name={str(s.newsletterFieldName) || "email"}
        placeholder={str(s.newsletterPlaceholder)}
        required
      />
      <button type="submit" className="bk-white-button">
        {str(s.newsletterButton)}
      </button>
      <p className="bk-news-status" role="status">
        {status}
      </p>
    </form>
  );
}

/** G6 / F1-F4: pink footer with menus, newsletter, legal line and giant wordmark. */
export default function BeautyKlubFooter() {
  const s = useBkSection("footer");
  const header = useBkSection("header");
  const { store, isPreview } = useStorefront();
  const href = useBkHref();
  // The newsletter needs a real sign-up URL on a live store; previews show it so it can be styled.
  const newsletterOn = s.showNewsletter === true && (Boolean(str(s.newsletterAction).trim()) || Boolean(isPreview));
  const appOn = s.showApp === true && Boolean(str(s.appUrl).trim());
  // Store social links (Theme & Design > social) first, then any extra links from this section.
  const storeSocial = listSocialLinks(store?.social_links).map((l) => ({ label: l.label, url: l.href, external: true }));
  const socials = [
    ...storeSocial,
    ...list(s.socialLinks)
      .filter((l) => str(l.label) && !storeSocial.some((x) => x.label.toLowerCase() === str(l.label).toLowerCase()))
      .map((l) => ({ label: str(l.label), url: href(l.url), external: false })),
  ];
  const style = str(s.style, "full");
  const menus = [
    { title: s.menu1Title, links: s.menu1Links },
    { title: s.menu2Title, links: s.menu2Links },
    { title: s.menu3Title, links: s.menu3Links },
  ].filter((m) => str(m.title) || list(m.links).length > 0);
  const lines = str(s.brandDescription).split("\n").filter(Boolean);
  const cities = csv(s.cityOptions);
  const brand = useBrand();
  const brandName = str(s.brandName) || brand.name;
  const [m1, m2] = brand.initials(header.monogramFirst, header.monogramSecond);
  const giantMark = brand.wordmark(s.wordmarkText);

  return (
    <footer
      id={str(s.anchorId).replace(/^#/, "") || undefined}
      className="bk-footer"
      data-style={style}
      style={cssVars({ "--bk-footer-bg": s.bgColor, "--bk-footer-text": s.textColor, "--bk-footer-mark": s.wordmarkColor })}
    >
      <div className="bk-container bk-footer-body">
        {brandName || lines.length ? (
          <div className="bk-footer-intro">
            {brandName ? <h2>{brandName}</h2> : null}
            {lines.length ? (
              <p>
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

        {style !== "minimal" ? (
          <div className="bk-footer-grid">
            {menus.map((m, i) => (
              <section key={i}>
                {m.title ? <h3>{str(m.title)}</h3> : null}
                {list(m.links).map((l, j) => (
                  <a key={`${l.label}-${j}`} href={href(l.url)}>
                    {str(l.label)}
                  </a>
                ))}
              </section>
            ))}
            {newsletterOn || appOn ? (
              <section className="bk-newsletter">
                {newsletterOn ? (
                  <>
                    <h3>{str(s.newsletterHeading)}</h3>
                    <Newsletter s={s} isPreview={Boolean(isPreview)} />
                    {s.newsletterConsent ? <small>{str(s.newsletterConsent)}</small> : null}
                  </>
                ) : null}
                {appOn ? (
                  <a className="bk-app-card" href={href(s.appUrl)}>
                    <Monogram first={m1} second={m2} />
                    <span>{str(s.appText)}</span>
                  </a>
                ) : null}
              </section>
            ) : null}
          </div>
        ) : null}

        <div className="bk-footer-line">
          <div>
            {list(s.legalLinks).map((l, i) => (
              <a key={`${l.label}-${i}`} href={href(l.url)}>
                {str(l.label)}
              </a>
            ))}
          </div>
          {s.showCity !== false && cities.length > 0 ? (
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
        <div className="bk-footer-line bk-bottom">
          <span>{str(s.copyrightText) || (brand.name ? `© ${brand.name}` : "")}</span>
          <div>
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
      </div>
      {s.showWordmark !== false && giantMark ? (
        <div className="bk-footer-mark" aria-hidden="true">
          <Wordmark text={giantMark} />
        </div>
      ) : null}
    </footer>
  );
}
