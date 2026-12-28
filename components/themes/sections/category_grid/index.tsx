"use client";

import { PageHeading } from "@/components/themes/shared/PageHeading";
import React from "react";
import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { selectCategoryGridItems } from "@/lib/themes/catalogPicker";

export function CategoryGridSection({
  settings = {},
  categories: propCategories,
}: {
  settings?: Record<string, any>;
  categories?: any[];
}) {
  const ctx = useStorefrontOptional();
  const isPreview = Boolean(ctx?.isPreview);
  const getStoreLink = useStoreLink();
  const categories = propCategories ?? ctx?.categories ?? [];

  const variant = settings.variant || "cards";
  const heading = settings.heading;
  const columns = parseInt(settings.columns, 10) || 3;
  const shape = settings.shape || "landscape";
  const ctaLabel = settings.ctaLabel;
  const ctaLink = settings.ctaLink ? getStoreLink(settings.ctaLink) : getStoreLink("/collections/all");

  const items = selectCategoryGridItems(
    { source: settings.source, categoryIds: settings.categoryIds },
    categories,
    { isPreview, products: ctx?.products }
  );

  if (!items || items.length === 0) {
    if (!isPreview || ctx?.store?.isShowcase) return null;
    return (
      <section className="w-full py-10 md:py-14 bg-[var(--pc-bg)]">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12">
          {heading && (
            <PageHeading
              data-editor-field="heading"
              className="pc-heading text-2xl md:text-3xl text-[var(--pc-text)] text-center mb-6"
            >
              {heading}
            </PageHeading>
          )}
          <div className="mx-auto max-w-xl rounded-[var(--pc-radius)] border border-dashed border-[var(--pc-border)] bg-[var(--pc-surface)] px-6 py-10 text-center">
            <LayoutGrid className="mx-auto mb-3 h-6 w-6 text-[var(--pc-muted)]" aria-hidden="true" />
            <p className="text-sm font-medium text-[var(--pc-text)]">
              Add categories to show them here
            </p>
            <p className="mt-1 text-xs text-[var(--pc-muted)]">
              This part hides automatically on your live store until you add categories.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const aspectClass =
    shape === "square"
      ? "aspect-square"
      : shape === "portrait"
      ? "aspect-[3/4]"
      : "aspect-[4/3]";

  const colsClass =
    columns === 2
      ? "grid-cols-2 md:grid-cols-2"
      : columns === 4
      ? "grid-cols-2 md:grid-cols-4"
      : "grid-cols-2 md:grid-cols-3";

  if (variant === "pills") {
    return (
      <section className="w-full py-10 md:py-14 bg-[var(--pc-bg)]">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12">
          {heading && (
            <PageHeading data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-xl font-bold uppercase tracking-tight text-[var(--pc-text)] mb-6">
              {heading}
            </PageHeading>
          )}
          <div className="flex flex-wrap gap-3">
            {items.map((cat) => (
              <Link
                key={cat.id}
                href={getStoreLink(`/collections/${cat.slug}`)}
                className="inline-flex min-h-[44px] items-center px-6 py-3 rounded-full border border-[var(--pc-border)] bg-[var(--pc-surface)] text-[11px] font-bold uppercase tracking-widest text-[var(--pc-text)] hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] transition-colors"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (variant === "circles") {
    return (
      <section className="w-full pt-10 pb-6 md:pt-14 bg-[var(--pc-bg)]">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12">
          {heading && (
            <PageHeading data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-3xl md:text-4xl text-[var(--pc-text)] text-center mb-8 md:mb-10">
              {heading}
            </PageHeading>
          )}
          <div
            className={cn(
              "grid gap-6 md:gap-10 justify-items-center",
              columns === 2 ? "grid-cols-2 md:grid-cols-2" : columns === 3 ? "grid-cols-2 md:grid-cols-3" : "grid-cols-2 md:grid-cols-4"
            )}
          >
            {items.map((cat) => (
              <Link
                key={cat.id}
                href={getStoreLink(`/collections/${cat.slug}`)}
                className="group block text-center w-full max-w-[220px]"
              >
                <div className="relative mx-auto aspect-square w-full overflow-hidden rounded-full bg-[var(--pc-surface)]">
                  {cat.image_url ? (
                    <img
                      src={cat.image_url}
                      alt={cat.name}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <span className="pc-caption mt-4 inline-block text-sm font-semibold text-[var(--pc-text)]">
                  {cat.name} <span aria-hidden>&rarr;</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (variant === "captions") {
    return (
      <section className="w-full pt-10 pb-6 md:pt-14 bg-[var(--pc-bg)]">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12">
          {(heading || ctaLabel) && (
            <div className="flex items-end justify-between mb-5 gap-4">
              {heading ? (
                <PageHeading data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-3xl md:text-4xl text-[var(--pc-text)]">{heading}</PageHeading>
              ) : (
                <span />
              )}
              {ctaLabel && (
                <Link href={ctaLink} className="text-sm text-[var(--pc-text)] hover:opacity-70">
                  <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
                </Link>
              )}
            </div>
          )}
          <div className={cn("grid gap-4 sm:gap-5", colsClass)}>
            {items.map((cat) => (
              <Link
                key={cat.id}
                href={getStoreLink(`/collections/${cat.slug}`)}
                className="group block text-center"
              >
                <div
                  className={cn(
                    "relative w-full overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)]",
                    aspectClass
                  )}
                >
                  {cat.image_url ? (
                    <img
                      src={cat.image_url}
                      alt={cat.name}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <span className="pc-caption mt-3 inline-block text-sm font-semibold text-[var(--pc-text)]">
                  {cat.name} <span aria-hidden>&rarr;</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full py-12 md:py-20 bg-[var(--pc-bg)]">
      <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12">
        {(heading || ctaLabel) && (
          <div className="flex items-end justify-between mb-10 gap-4">
            {heading ? (
              <PageHeading data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-2xl md:text-3xl font-bold tracking-tight text-[var(--pc-text)]">
                {heading}
              </PageHeading>
            ) : (
              <span />
            )}
            {ctaLabel && (
              <Link
                href={ctaLink}
                className="inline-flex min-h-[44px] items-center text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              >
                <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
              </Link>
            )}
          </div>
        )}

        <div className={cn("grid gap-4 sm:gap-6", colsClass)}>
          {items.map((cat) => (
            <Link
              key={cat.id}
              href={getStoreLink(`/collections/${cat.slug}`)}
              className={cn(
                "group relative flex items-end overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)]",
                aspectClass
              )}
            >
              {cat.image_url ? (
                <img
                  src={cat.image_url}
                  alt={cat.name}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--pc-text)_8%,var(--pc-surface))]" />
              )}
              {variant !== "minimal" && (
                <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--pc-text)_30%,transparent)]" />
              )}
              {variant === "tiles" ? (
                <div className="relative z-10 p-3">
                  <span className="inline-block bg-[var(--pc-bg)] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--pc-text)]">
                    {cat.name}
                  </span>
                </div>
              ) : (
                <div className="relative z-10 w-full p-5">
                  <h3
                    className={cn(
                      "pc-heading text-lg font-semibold md:text-xl",
                      cat.image_url ? "text-[var(--pc-bg)]" : "text-[var(--pc-text)]"
                    )}
                  >
                    {cat.name}
                  </h3>
                </div>
              )}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function useStorefrontOptional() {
  try {
    return useStorefront();
  } catch {
    return null;
  }
}
