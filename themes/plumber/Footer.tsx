"use client";

import React from "react";
import Link from "next/link";
import { usePlumberMenu } from "./Header";
import { Mark } from "./parts";
import { SocialIcon, SocialLinks } from "@/components/themes/shared/SocialLinks";
import { listSocialLinks, socialHref } from "@/lib/social/links";
import { usePlumber } from "./usePlumber";

export default function PlumberFooter() {
  const { content, store, isPreview } = usePlumber();
  const menu = usePlumberMenu();
  const f = content.footer ?? {};

  const brandName = String(f.brandName || content.header?.brandName || store?.name || (isPreview ? "Bracken Pipe & Heat" : "")).trim();
  const phone = String(f.phone ?? "").trim();
  const phoneDigits = phone.replace(/[^+\d]/g, "");
  const email = String(f.email ?? "").trim();
  // The footer's own Instagram link wins over the saved one.
  const saved = (store?.social_links ?? {}) as Record<string, string>;
  const override = String(f.instagramUrl ?? "").trim();
  const socialLinks = socialHref("instagram", override) ? { ...saved, instagram: override } : saved;
  const links = listSocialLinks(socialLinks);
  // The editor keeps an Instagram sample so the website owner can see where it goes.
  const showSample = isPreview && !links.some((l) => l.platform === "instagram");
  const count = links.length + (showSample ? 1 : 0);
  const socials =
    count > 0 ? (
      <div className="bp-footer-socials">
        {showSample ? (
          <span className="bp-footer-social" aria-label="Instagram">
            <SocialIcon platform="instagram" className="bp-footer-social-icon" />
          </span>
        ) : null}
        <SocialLinks links={socialLinks} className="bp-footer-social-list" iconClassName="bp-footer-social-icon" />
      </div>
    ) : null;
  const copyright = String(f.copyright || (brandName ? `© ${new Date().getFullYear()} ${brandName}` : "")).trim();

  return (
    <Mark id="footer">
      <footer className="bp-footer">
        <div className="bp-wrap">
          <div className="bp-footer-top">
            <div className="bp-footer-brand">
              {brandName ? <p className="bp-display bp-footer-name">{brandName}</p> : null}
              {f.line ? <p className="bp-footer-sub">{String(f.line)}</p> : null}
            </div>

            <div className="bp-footer-contact">
              {f.contactLabel ? <p className="bp-mono bp-footer-label">{String(f.contactLabel)}</p> : null}
              {phone && phoneDigits ? (
                <a className="bp-footer-text" href={`tel:${phoneDigits}`}>
                  {phone}
                </a>
              ) : null}
              {email ? (
                <a className="bp-footer-text" href={`mailto:${email}`}>
                  {email}
                </a>
              ) : null}
              {f.area ? <p className="bp-footer-text">{String(f.area)}</p> : null}
              {f.hours ? <p className="bp-footer-text">{String(f.hours)}</p> : null}
            </div>

            <div className="bp-footer-nav-wrap">
              <nav aria-label="Footer navigation" className="bp-footer-nav">
                {menu.map((item) => (
                  <Link key={item.key} className="bp-footer-link" href={item.href}>
                    {item.label}
                  </Link>
                ))}
              </nav>

              {count === 1 ? socials : null}
            </div>
          </div>

          {count > 1 ? socials : null}

          <div className="bp-footer-bottom">
            <span>{copyright}</span>
          </div>
        </div>
      </footer>
    </Mark>
  );
}
