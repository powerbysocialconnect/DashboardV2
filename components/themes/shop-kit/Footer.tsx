"use client";

import React from "react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { resolveNavPageLink } from "@/lib/menus/navPageHelpers";
import { listSocialLinks } from "@/lib/social/links";
import { editable, str, useKitSection } from "./shared";

export default function ShopKitFooter() {
  const s = useKitSection("footer");
  const { store, footerPages = [], isPreview, showPlatformBadge } = useStorefront();
  const getStoreLink = useStoreLink();
  const name = str(s.brandName) || str(store?.name);
  const social = listSocialLinks(store?.social_links);
  const email = str(s.email).trim();
  const phone = str(s.phone).trim();
  const address = str(s.address).trim();
  const hidden = s.enabled === false;
  const minimal = hidden || s.style === "minimal";
  const copyright = str(s.copyrightText) || (name ? `© ${name}` : "");

  // A hidden footer still carries the platform line where the plan requires it.
  if (hidden && showPlatformBadge === false) return null;

  return (
    <footer className="kit-footer">
      {!minimal ? (
        <div className="kit-wrap kit-footer-grid">
          <div className="kit-footer-brand">
            {name ? <p className="kit-footer-name">{name}</p> : null}
            {str(s.brandDescription) ? <p {...editable(isPreview, "brandDescription")}>{str(s.brandDescription)}</p> : null}
          </div>
          {footerPages.length > 0 ? (
            <section>
              <h2 className="kit-eyebrow">{str(s.linksHeading)}</h2>
              <ul>
                {footerPages.map((page, i) => {
                  const link = resolveNavPageLink(page, getStoreLink);
                  return (
                    <li key={`${page.title}-${i}`}>
                      <a href={link.href} {...(link.openInNewTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                        {page.title}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          {social.length > 0 ? (
            <section>
              <h2 className="kit-eyebrow">{str(s.followHeading)}</h2>
              <ul>
                {social.map((l) => (
                  <li key={l.platform}>
                    <a href={l.href} target="_blank" rel="noopener noreferrer">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {email || phone || address ? (
            <section>
              <h2 className="kit-eyebrow">{str(s.contactHeading)}</h2>
              <ul>
                {email ? (
                  <li>
                    <a href={`mailto:${email}`}>{email}</a>
                  </li>
                ) : null}
                {phone ? (
                  <li>
                    <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a>
                  </li>
                ) : null}
                {address ? <li className="kit-address">{address}</li> : null}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
      <div className="kit-wrap kit-footer-line">
        {hidden ? <span /> : <span {...editable(isPreview, "copyrightText")}>{copyright}</span>}
        {showPlatformBadge !== false ? (
          <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
            Built with PixeoCommerce
          </a>
        ) : null}
      </div>
    </footer>
  );
}
