"use client";

import React, { useMemo } from "react";
import { renderSanitizedRichTextHtml } from "@/lib/pages/richText";
import { useStorefrontOptional, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { isBookPath } from "@/lib/bookings/live";
import { shouldHideBookButtons } from "@/lib/bookings/sectionLinks";

export function RichText({
  doc,
  fallbackText,
}: {
  doc?: Record<string, unknown> | null;
  fallbackText?: string;
}) {
  const getStoreLink = useStoreLink();
  const hideBookLinks = shouldHideBookButtons(useStorefrontOptional());

  const html = useMemo(() => {
    if (!doc || typeof doc !== "object") return null;
    try {
      return renderSanitizedRichTextHtml(doc, (href) =>
        // An empty address keeps the words and drops the link.
        hideBookLinks && isBookPath(href) ? "" : getStoreLink(href)
      );
    } catch {
      return null;
    }
  }, [doc, getStoreLink, hideBookLinks]);

  if (html) {
    return (
      <div
        className="text-[15px] leading-[1.8] text-[var(--pc-muted)] space-y-4 [&_h2]:pc-heading [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-[var(--pc-text)] [&_h2]:mt-6 [&_h3]:pc-heading [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-[var(--pc-text)] [&_h3]:mt-4 [&_h4]:pc-heading [&_h4]:text-base [&_h4]:font-bold [&_h4]:text-[var(--pc-text)] [&_h4]:mt-4 [&_.pxc-label]:block [&_.pxc-label]:text-[11px] [&_.pxc-label]:font-bold [&_.pxc-label]:uppercase [&_.pxc-label]:tracking-[0.22em] [&_.pxc-label]:text-[var(--pc-muted)] [&_a]:text-[var(--pc-accent)] [&_a]:underline [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--pc-border)] [&_blockquote]:pl-4 [&_blockquote]:italic [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-[var(--pc-border)] [&_th]:p-2 [&_th]:text-left [&_th]:text-[var(--pc-text)] [&_td]:border [&_td]:border-[var(--pc-border)] [&_td]:p-2 [&_img]:rounded-[var(--pc-radius)] [&_img]:max-w-full [&_hr]:border-[var(--pc-border)]"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <div className="mx-auto">
      {String(fallbackText || "")
        .split("\n")
        .filter(Boolean)
        .map((paragraph, i) => (
          <p
            key={i}
            className="text-[15px] leading-[1.8] text-[var(--pc-muted)] mb-4 last:mb-0"
          >
            {paragraph}
          </p>
        ))}
    </div>
  );
}
