"use client";

import React, { useState } from "react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { Icon, Monogram, Wordmark, csv, cssVars, list, str, useBkHref, useBkSection } from "./shared";

/** F4: newsletter. Checks the address and shows the merchant's message (no list is connected yet). */
function Newsletter({ s }: { s: Record<string, any> }) {
  const [status, setStatus] = useState("");
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.querySelector<HTMLInputElement>("input[type=email]");
        setStatus(input?.checkValidity() && input.value ? str(s.newsletterSuccess) : str(s.newsletterInvalid));
      }}
    >
      <label className="bk-sr-only" htmlFor="bk-news-email">
        {str(s.emailLabel)}
      </label>
      <input id="bk-news-email" type="email" placeholder={str(s.newsletterPlaceholder)} required />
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
  const { store } = useStorefront();
  const href = useBkHref();
  const style = str(s.style, "full");
  const menus = [
    { title: s.menu1Title, links: s.menu1Links },
    { title: s.menu2Title, links: s.menu2Links },
    { title: s.menu3Title, links: s.menu3Links },
  ].filter((m) => str(m.title) || list(m.links).length > 0);
  const lines = str(s.brandDescription).split("\n").filter(Boolean);
  const cities = csv(s.cityOptions);
  const brandName = str(s.brandName) || str(store?.name);

  return (
    <footer
      id={str(s.anchorId) || undefined}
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
            {s.showNewsletter !== false || s.showApp !== false ? (
              <section className="bk-newsletter">
                {s.showNewsletter !== false ? (
                  <>
                    <h3>{str(s.newsletterHeading)}</h3>
                    <Newsletter s={s} />
                    {s.newsletterConsent ? <small>{str(s.newsletterConsent)}</small> : null}
                  </>
                ) : null}
                {s.showApp !== false ? (
                  <a className="bk-app-card" href={href(s.appUrl)}>
                    <Monogram first={str(header.monogramFirst)} second={str(header.monogramSecond)} />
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
          <span>{str(s.copyrightText)}</span>
          <div>
            {list(s.socialLinks).map((l, i) => (
              <a key={`${l.label}-${i}`} href={href(l.url)}>
                {str(l.label)}
              </a>
            ))}
          </div>
        </div>
      </div>
      {s.showWordmark !== false && str(s.wordmarkText) ? (
        <div className="bk-footer-mark" aria-hidden="true">
          <Wordmark text={str(s.wordmarkText)} />
        </div>
      ) : null}
    </footer>
  );
}
