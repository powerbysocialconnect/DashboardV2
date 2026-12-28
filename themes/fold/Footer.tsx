"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import { validSocialUrl } from "./socials";
import { PAGE_PATHS, useFold } from "./useFold";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import {
  DEFAULT_NEWSLETTER_CONSENT,
  useNewsletterSignup,
} from "@/components/themes/shared/useNewsletterSignup";

export default function FoldFooter() {
  const { content, hasPage, isPreview, link } = useFold();
  const storefront = useStorefrontOptional();
  const s = content.footer;
  const hd = content.header;
  const form = resolveNewsletterFormConfig(
    { newsletterAction: s?.newsletterAction, newsletterFieldName: s?.newsletterFieldName },
    isPreview
  );
  const consentText =
    typeof s?.consentText === "string" && s.consentText.trim()
      ? s.consentText.trim()
      : DEFAULT_NEWSLETTER_CONSENT;
  const signup = useNewsletterSignup({
    storeId: storefront?.store?.id ?? null,
    subdomain: storefront?.subdomain ?? null,
    isPreview,
    action: form.action,
    fieldName: form.fieldName,
    consentText,
  });
  if (!s || s.enabled === false) return null;

  const homeHref = link(PAGE_PATHS.home);
  const menuHref = link(PAGE_PATHS.menu);
  const aboutHref = link(PAGE_PATHS.about);
  const galleryHref = aboutHref ? `${aboutHref}#gallery` : "";
  const rv = content.reviews;
  const rvItems = Array.isArray(rv?.items) ? rv.items.filter((r: any) => r?.quote) : [];
  const hasReviews = Boolean(rv && rv.enabled !== false && (rvItems.length > 0 || String(rv.ratingNumber ?? "").trim()));
  const reviewsHref = aboutHref && hasReviews ? `${aboutHref}#reviews` : "";
  const blogHref = hasPage("blog") ? link(PAGE_PATHS.blog) : "";

  const instagram = validSocialUrl(s.instagramUrl, isPreview);
  const facebook = validSocialUrl(s.facebookUrl, isPreview);
  const hasVisitInfo = Boolean(s.addressLine1 || s.addressLine2 || s.phone || s.hoursLine1 || s.hoursLine2 || s.note);

  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="ft-grid">
          <div>
            {s.brandName ? <p className="ft-brand">{s.brandName}</p> : null}
            {s.blurb ? <p className="ft-blurb">{s.blurb}</p> : null}
            {form.visible ? (
              <>
                <form className="news" noValidate onSubmit={signup.handleSubmit}>
                  <input {...signup.honeypotProps} />
                  <input
                    type="email"
                    name={form.fieldName}
                    required
                    value={signup.email}
                    onChange={(e) => signup.setEmail(e.target.value)}
                    placeholder={String(s.newsletterPlaceholder || "Email for café news")}
                    aria-label={String(s.newsletterPlaceholder || "Email for café news")}
                    autoComplete="email"
                  />
                  <button type="submit" disabled={signup.submitting} aria-label="Subscribe">
                    <ArrowRight className="ico" aria-hidden />
                  </button>
                </form>
                <p className="form-status small" style={{ opacity: 0.75 }}>{consentText}</p>
                <p className="form-status small" role="status">
                  {signup.message}
                </p>
              </>
            ) : null}
          </div>

          <div className="ft-col">
            {s.exploreHeading ? <p className="eyebrow">{s.exploreHeading}</p> : null}
            <ul>
              {hd.navHome ? (
                <li>
                  <Link href={homeHref}>{hd.navHome}</Link>
                </li>
              ) : null}
              {hd.navMenu && menuHref ? (
                <li>
                  <Link href={menuHref}>{hd.navMenu}</Link>
                </li>
              ) : null}
              {hd.navAbout && aboutHref ? (
                <li>
                  <Link href={aboutHref}>{hd.navAbout}</Link>
                </li>
              ) : null}
              {hd.navGallery && galleryHref ? (
                <li>
                  <Link href={galleryHref}>{hd.navGallery}</Link>
                </li>
              ) : null}
              {hd.navReviews && reviewsHref ? (
                <li>
                  <Link href={reviewsHref}>{hd.navReviews}</Link>
                </li>
              ) : null}
              {hd.navBlog && blogHref ? (
                <li>
                  <Link href={blogHref}>{hd.navBlog}</Link>
                </li>
              ) : null}
            </ul>
          </div>

          {hasVisitInfo ? (
            <div className="ft-col">
              {s.visitHeading ? <p className="eyebrow">{s.visitHeading}</p> : null}
              {s.addressLine1 || s.addressLine2 || s.phone ? (
                <p className="ft-addr">
                  {s.addressLine1 ? (
                    <>
                      {s.addressLine1}
                      <br />
                    </>
                  ) : null}
                  {s.addressLine2 ? (
                    <>
                      {s.addressLine2}
                      <br />
                    </>
                  ) : null}
                  {s.phone ? <a href={`tel:${String(s.phone).replace(/\s+/g, "")}`}>{s.phone}</a> : null}
                </p>
              ) : null}
              {s.hoursLine1 || s.hoursLine2 ? (
                <p className="ft-hours">
                  {s.hoursLine1 ? (
                    <>
                      {s.hoursLine1}
                      <br />
                    </>
                  ) : null}
                  {s.hoursLine2 || null}
                </p>
              ) : null}
              {s.note ? <p className="ft-note">{s.note}</p> : null}
            </div>
          ) : null}

          {instagram || facebook ? (
            <div className="ft-col">
              {s.followHeading ? <p className="eyebrow">{s.followHeading}</p> : null}
              <div className="ft-social">
                {instagram ? (
                  <a href={instagram} target="_blank" rel="noopener noreferrer">
                    Instagram
                  </a>
                ) : null}
                {facebook ? (
                  <a href={facebook} target="_blank" rel="noopener noreferrer">
                    Facebook
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {s.copyrightText ? <p className="ft-base">{s.copyrightText}</p> : null}
      </div>
    </footer>
  );
}
