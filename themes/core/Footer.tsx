"use client";

import React from "react";
import Link from "next/link";
import { Music } from "lucide-react";
import { Facebook, Instagram, Youtube } from "@/components/ui/social-icons";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";

export default function CoreFooter() {
  const { store, footerPages, sections } = useStorefront();
  const getStoreLink = useStoreLink();

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = footerSection.brandName || store?.name || "";
  const headline = store?.footer_headline || "";
  const description = footerSection.brandDescription || store?.footer_description || "";
  const showSocial = footerSection.showSocialLinks !== false;
  const copyrightText =
    footerSection.copyrightText || `© ${new Date().getFullYear()} ${storeName}`;

  return (
    <footer className="py-24 border-t border-[var(--pc-border)] bg-[var(--pc-bg)]">
      <div className="max-w-4xl mx-auto px-4 flex flex-col items-center text-center">
        <div className="mb-10">
          <Link href={getStoreLink("/")} className="block group">
            {store?.logo_url ? (
              <img src={store.logo_url} alt={storeName} className={STOREFRONT_LOGO_FOOTER_CLASSES} />
            ) : (
              <div className="w-12 h-12 bg-[var(--pc-accent)] rounded-lg flex items-center justify-center text-[var(--pc-accent-text)] font-black text-xl group-hover:scale-105 transition-transform">
                {storeName.charAt(0).toUpperCase()}
              </div>
            )}
          </Link>
        </div>

        {(headline || description) && (
          <div className="mb-12 space-y-4 max-w-2xl">
            {headline && (
              <h2 className="pc-heading text-xl md:text-2xl font-bold tracking-tight text-[var(--pc-text)]">
                {headline}
              </h2>
            )}
            {description && (
              <p className="text-[14px] leading-relaxed text-[var(--pc-muted)] font-normal">
                {description}
              </p>
            )}
          </div>
        )}

        {showSocial && store?.social_links && Object.values(store.social_links).some((v) => !!v) && (
          <div className="flex items-center justify-center gap-8 mb-16">
            {store.social_links.facebook && (
              <a
                href={store.social_links.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:opacity-40 transition-opacity"
              >
                <Facebook className="w-6 h-6 text-[var(--pc-text)] stroke-[1.5]" />
              </a>
            )}
            {store.social_links.instagram && (
              <a
                href={store.social_links.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:opacity-40 transition-opacity"
              >
                <Instagram className="w-6 h-6 text-[var(--pc-text)] stroke-[1.5]" />
              </a>
            )}
            {store.social_links.youtube && (
              <a
                href={store.social_links.youtube}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:opacity-40 transition-opacity"
              >
                <Youtube className="w-6 h-6 text-[var(--pc-text)] stroke-[1.5]" />
              </a>
            )}
            {store.social_links.tiktok && (
              <a
                href={store.social_links.tiktok}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:opacity-40 transition-opacity"
              >
                <Music className="w-6 h-6 text-[var(--pc-text)] stroke-[1.5]" />
              </a>
            )}
            {store.social_links.x && (
              <a
                href={store.social_links.x}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:opacity-40 transition-opacity"
              >
                <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current text-[var(--pc-text)]">
                  <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932 6.064-6.932zm-1.294 19.486h2.039L6.482 3.239h-2.19l13.315 17.4z" />
                </svg>
              </a>
            )}
          </div>
        )}

        {footerPages.length > 0 && (
          <div className="flex flex-wrap justify-center gap-x-8 gap-y-4 mb-12">
            {footerPages.map((page) => (
              <Link
                key={page.slug}
                href={getStoreLink(`/${page.slug}`)}
                className="text-[11px] font-bold uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              >
                {page.title}
              </Link>
            ))}
          </div>
        )}

        <div className="pt-8 border-t border-[color-mix(in_srgb,var(--pc-text)_3%,transparent)] w-full">
          <p className="text-[10px] text-[var(--pc-muted)] uppercase tracking-[0.3em] font-medium leading-none">
            {copyrightText}
          </p>
        </div>
      </div>
    </footer>
  );
}
