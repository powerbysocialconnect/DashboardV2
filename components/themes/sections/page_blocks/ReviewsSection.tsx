"use client";

import { PageHeading } from "@/components/themes/shared/PageHeading";
import React from "react";
import { MessageSquareQuote } from "lucide-react";
import { cn } from "@/lib/utils";
import { readReviews } from "@/lib/pages/reviewsPart";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import type { PageSection } from "@/types/database";
import { ReviewStars } from "./ReviewStars";

/**
 * Customer quotes. Plain React text only. With no real quote, a live store shows nothing at all;
 * only the editor preview shows a hint, so no made-up review can ever be public.
 */
export function ReviewsSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const { heading, items } = readReviews(section);

  if (items.length === 0) {
    if (!isPreview) return null;
    return (
      <section className="mx-auto max-w-[1400px] px-6 py-10 md:px-[54px]">
        <div className="mx-auto max-w-xl rounded-[var(--pc-radius)] border border-dashed border-[var(--pc-border)] bg-[var(--pc-surface)] px-6 py-10 text-center">
          <MessageSquareQuote className="mx-auto mb-3 h-6 w-6 text-[var(--pc-muted)]" aria-hidden="true" />
          <p className="text-sm font-medium text-[var(--pc-text)]">Add a customer quote to show it here</p>
          <p className="mt-1 text-xs text-[var(--pc-muted)]">This part stays hidden on your live store until you add one.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1400px] px-6 py-12 md:px-[54px] md:py-16">
      {heading && (
        <PageHeading data-editor-field={isPreview ? "review_heading" : undefined} className="pc-heading mb-8 text-2xl font-black uppercase tracking-tight text-[var(--pc-text)] md:text-3xl">
          {heading}
        </PageHeading>
      )}
      <ul
        className={cn(
          "grid list-none gap-5 p-0",
          items.length === 1 ? "max-w-xl" : items.length === 2 ? "max-w-4xl md:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"
        )}
      >
        {items.map((it, i) => (
          <li key={i}>
            <figure className="h-full rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-surface)] p-6">
              {it.stars > 0 && <ReviewStars stars={it.stars} className="mb-4 text-[var(--pc-text)]" />}
              <blockquote className="text-[15px] leading-[1.7] text-[var(--pc-text)]">&ldquo;{it.quote}&rdquo;</blockquote>
              {(it.name || it.role) && (
                <figcaption className="mt-5 text-[13px]">
                  {it.name && <span className="font-bold text-[var(--pc-text)]">{it.name}</span>}
                  {it.name && it.role ? ", " : ""}
                  {it.role && <span className="text-[var(--pc-muted)]">{it.role}</span>}
                </figcaption>
              )}
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}
