"use client";

import React from "react";
import Link from "next/link";
import { Award } from "lucide-react";
import { cn } from "@/lib/utils";
import { filledLogoItems, readLogoStrip, type LogoStripItem } from "@/lib/pages/parts/logo_strip";
import { useStorefrontOptional, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import type { PageSection } from "@/types/database";

function LogoContent({ item, grayscale }: { item: LogoStripItem; grayscale: boolean }) {
  const hoverClass = grayscale
    ? "grayscale opacity-70 hover:grayscale-0 hover:opacity-100 focus-visible:grayscale-0 focus-visible:opacity-100 transition duration-200"
    : "";

  if (item.image_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={item.image_url}
        alt={item.name || ""}
        className={cn("h-8 md:h-10 w-auto max-w-[140px] object-contain", hoverClass)}
      />
    );
  }

  return (
    <span
      className={cn(
        "pc-heading inline-flex min-h-8 md:min-h-10 items-center text-sm md:text-base font-black uppercase tracking-[0.22em] text-[var(--pc-text)]",
        grayscale ? "opacity-60 hover:opacity-100 transition-opacity duration-200" : ""
      )}
    >
      {item.name}
    </span>
  );
}

function LogoSlot({
  item,
  grayscale,
  getStoreLink,
}: {
  item: LogoStripItem;
  grayscale: boolean;
  getStoreLink: (path: string) => string;
}) {
  const content = <LogoContent item={item} grayscale={grayscale} />;
  if (!item.link) {
    return <div className="flex items-center justify-center shrink-0">{content}</div>;
  }

  if (/^https?:\/\//i.test(item.link)) {
    return (
      <a
        href={item.link}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={item.name || "Partner link"}
        className="flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4"
      >
        {content}
      </a>
    );
  }

  const href = item.link.startsWith("/") ? getStoreLink(item.link) : item.link;
  return (
    <Link
      href={href}
      aria-label={item.name || "Partner link"}
      className="flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4"
    >
      {content}
    </Link>
  );
}

/** Logo strip block: 2 to 8 partner, press or brand logos in a row or auto-scrolling strip. */
export function LogoStripSection({ section }: { section: PageSection & Record<string, any> }) {
  const ctx = useStorefrontOptional();
  const isPreview = Boolean(ctx?.isPreview);
  const getStoreLink = useStoreLink();
  const data = readLogoStrip(section);
  const filled = filledLogoItems(data.logos);

  if (filled.length === 0) {
    if (!isPreview || ctx?.store?.isShowcase) return null;
    return (
      <section className="mx-auto max-w-[1400px] px-6 py-10 md:px-[54px] md:py-14">
        <div className="mx-auto max-w-xl rounded-[var(--pc-radius)] border border-dashed border-[var(--pc-border)] bg-[var(--pc-surface)] px-6 py-8 text-center">
          <Award className="mx-auto mb-2.5 h-6 w-6 text-[var(--pc-muted)]" aria-hidden="true" />
          <p className="text-sm font-medium text-[var(--pc-text)]">Add partner or press logos to show them here</p>
          <p className="mt-1 text-xs text-[var(--pc-muted)]">
            This part hides automatically on your live store until you add at least one logo.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1400px] px-6 py-10 md:px-[54px] md:py-14 overflow-hidden">
      <div className="text-center">
        {data.label && (
          <p
            data-editor-field={isPreview ? "logo_label" : undefined}
            className="mb-8 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--pc-muted)]"
          >
            {data.label}
          </p>
        )}

        {data.layout === "scroll" ? (
          <div className="relative overflow-hidden">
            <style>{`@keyframes pxcLogoMarquee { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }`}</style>
            <div
              className="flex w-max items-center hover:[animation-play-state:paused] motion-reduce:w-full motion-reduce:animate-none"
              style={{ animation: "pxcLogoMarquee 24s linear infinite" }}
            >
              <div className="flex shrink-0 items-center motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center">
                {filled.map((item) => (
                  <div key={item.id} className="shrink-0 pr-10 md:pr-14">
                    <LogoSlot item={item} grayscale={data.grayscale} getStoreLink={getStoreLink} />
                  </div>
                ))}
              </div>
              <div aria-hidden="true" className="flex shrink-0 items-center motion-reduce:hidden">
                {filled.map((item) => (
                  <div key={`dup-${item.id}`} className="shrink-0 pr-10 md:pr-14">
                    <LogoSlot item={{ ...item, link: "" }} grayscale={data.grayscale} getStoreLink={getStoreLink} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-6 place-items-center [&>*:last-child:nth-child(odd)]:col-span-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-10 md:gap-14">
            {filled.map((item) => (
              <LogoSlot key={item.id} item={item} grayscale={data.grayscale} getStoreLink={getStoreLink} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
