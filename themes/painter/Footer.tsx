"use client";

import React from "react";
import Link from "next/link";
import { useMenu } from "./Header";
import { useSocials } from "./parts";
import { usePainter } from "./usePainter";

export default function PainterFooter() {
  const { content, store, isPreview } = usePainter();
  const menu = useMenu();
  const f = content.footer ?? {};
  const socials = useSocials({ instagram: f.instagramUrl, linkedin: f.linkedinUrl }).filter(
    (s) => s.key === "instagram" || Boolean(s.url)
  );
  const phone = String(f.phone ?? "").trim();
  const phoneDigits = phone.replace(/[^+\d]/g, "");
  const email = String(f.email ?? "").trim();
  const brandName = String(content.header?.brandName || store?.name || (isPreview ? "Alder & Ochre" : "")).trim();
  const copyright = String(f.copyright || (brandName ? `© ${new Date().getFullYear()} ${brandName}` : "")).trim();

  return (
    <footer className="ao-footer">
      <div className="ao-wrap ao-footer-inner">
        <div className="ao-footer-grid">
          <div className="ao-footer-brand">
            <p className="ao-footer-name">{brandName}</p>
            {f.line ? <p className="ao-footer-sub">{f.line}</p> : null}
          </div>

          <div className="ao-footer-contact">
            {f.contactLabel ? <p className="ao-mono ao-footer-label">{f.contactLabel}</p> : null}
            {phone && phoneDigits ? (
              <a className="ao-footer-text" href={`tel:${phoneDigits}`}>
                {phone}
              </a>
            ) : null}
            {email ? (
              <a className="ao-footer-text" href={`mailto:${email}`}>
                {email}
              </a>
            ) : null}
            {f.area ? <p className="ao-footer-text">{f.area}</p> : null}
            {f.hours ? <p className="ao-footer-text">{f.hours}</p> : null}
          </div>

          <nav aria-label="Footer navigation" className="ao-footer-nav">
            {menu.map((item) => (
              <Link key={item.key} className="ao-footer-link" href={item.href}>
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {socials.length > 0 ? (
          <div className="ao-footer-social-row">
            {socials.map(({ key, label, url, Icon }) =>
              url ? (
                <a
                  key={key}
                  className="ao-footer-social"
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                >
                  <Icon size={18} aria-hidden />
                </a>
              ) : (
                <span key={key} className="ao-footer-social" aria-label={label}>
                  <Icon size={18} aria-hidden />
                </span>
              )
            )}
          </div>
        ) : null}

        <div className="ao-footer-bottom">
          <p className="ao-footer-copy">{copyright}</p>
        </div>
      </div>
    </footer>
  );
}
