"use client";

import React from "react";
import Link from "next/link";
import { usePlumberMenu } from "./Header";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

function InstagramIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </svg>
  );
}

export default function PlumberFooter() {
  const { content, store, isPreview } = usePlumber();
  const menu = usePlumberMenu();
  const f = content.footer ?? {};

  const brandName = String(f.brandName || content.header?.brandName || store?.name || (isPreview ? "Bracken Pipe & Heat" : "")).trim();
  const phone = String(f.phone ?? "").trim();
  const phoneDigits = phone.replace(/[^+\d]/g, "");
  const email = String(f.email ?? "").trim();
  const instagramUrl = String(f.instagramUrl || (store?.social_links as Record<string, string> | undefined)?.instagram || "").trim();
  const showInstagram = Boolean(instagramUrl) || isPreview;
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

              {showInstagram ? (
                instagramUrl ? (
                  <a
                    className="bp-footer-social"
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                  >
                    <InstagramIcon />
                  </a>
                ) : (
                  <span className="bp-footer-social" aria-label="Instagram">
                    <InstagramIcon />
                  </span>
                )
              ) : null}
            </div>
          </div>

          <div className="bp-footer-bottom">
            <span>{copyright}</span>
          </div>
        </div>
      </footer>
    </Mark>
  );
}
