"use client";

import React from "react";
import { Facebook, Instagram, Tiktok, XLogo, Youtube } from "@/components/ui/social-icons";
import { listSocialLinks, type SocialPlatform } from "@/lib/social/links";

const ICONS: Record<SocialPlatform, React.ComponentType<{ className?: string }>> = {
  instagram: Instagram,
  tiktok: Tiktok,
  x: XLogo,
  facebook: Facebook,
  youtube: Youtube,
};

/** A store's social media icons. Renders nothing when no link is set. */
export function SocialLinks({
  links,
  className,
  iconClassName = "w-5 h-5",
}: {
  links: unknown;
  className?: string;
  iconClassName?: string;
}) {
  const items = listSocialLinks(links);
  if (items.length === 0) return null;

  return (
    <div className={className ?? "flex flex-wrap items-center justify-center gap-6"}>
      {items.map(({ platform, label, href }) => {
        const Icon = ICONS[platform];
        return (
          <a
            key={platform}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            title={label}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[var(--pc-text)] hover:opacity-40 transition-opacity"
          >
            <Icon className={iconClassName} />
          </a>
        );
      })}
    </div>
  );
}
