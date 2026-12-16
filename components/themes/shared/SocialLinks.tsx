"use client";

import React from "react";
import { Globe, Mail } from "lucide-react";
import { SOCIAL_ICON_PATHS } from "@/lib/social/icons";
import { listSocialLinks, type SocialPlatform } from "@/lib/social/links";

/** One monochrome network mark; it takes the colour of the text around it. */
export function SocialIcon({ platform, className = "w-5 h-5" }: { platform: SocialPlatform; className?: string }) {
  if (platform === "email") return <Mail className={className} strokeWidth={1.8} aria-hidden="true" />;
  if (platform === "website") return <Globe className={className} strokeWidth={1.8} aria-hidden="true" />;
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true" focusable="false">
      <path d={SOCIAL_ICON_PATHS[platform]} />
    </svg>
  );
}

/** Attributes for a social link: web links open in a new tab, email opens the mail app. */
export function socialLinkProps(platform: SocialPlatform, label: string, href: string) {
  return {
    href,
    "aria-label": label,
    title: label,
    ...(platform === "email" ? {} : { target: "_blank", rel: "noopener noreferrer" }),
  };
}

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
    <div className={className ?? "flex flex-wrap items-center justify-center gap-2"}>
      {items.map(({ platform, label, href }) => (
        <a
          key={platform}
          {...socialLinkProps(platform, label, href)}
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[var(--pc-text)] hover:opacity-40 transition-opacity"
        >
          <SocialIcon platform={platform} className={iconClassName} />
        </a>
      ))}
    </div>
  );
}
