"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { isBlankHtml } from "@/lib/products/sanitizeProductHtml";
import { cn } from "@/lib/utils";
import type { ProjectViewProps } from "./themeViews";

const eyebrow = "text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)]";

export default function ProjectView({ project, next }: ProjectViewProps) {
  const link = useStoreLink();
  const ui = useUIStrings();
  const { gallery } = project;

  // Rows of one wide photo then two side by side; a photo left alone at the end stays wide.
  const isWide = (index: number) => index % 3 === 0 || (index % 3 === 1 && index === gallery.length - 1);

  return (
    <article className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 md:py-16">
      <header className="max-w-3xl">
        <p className={cn(eyebrow, "flex flex-wrap items-center gap-x-3")}>
          <Link href={link("/work")} className="inline-flex min-h-11 items-center hover:text-[var(--pc-text)]">
            {ui.work}
          </Link>
          {project.category && (
            <>
              <span aria-hidden="true" className="h-px w-6 bg-[var(--pc-border)]" />
              <span>{project.category}</span>
            </>
          )}
        </p>
        <h1 className="pc-heading mt-2 break-words text-4xl leading-[1.05] md:text-6xl">{project.title}</h1>
        {project.subtitle && (
          <p className="mt-5 text-lg leading-relaxed text-[var(--pc-muted)] md:text-xl">{project.subtitle}</p>
        )}
      </header>

      {project.coverUrl && (
        <img
          src={project.coverUrl}
          alt={project.title}
          className="mt-8 aspect-[4/3] w-full rounded-[var(--pc-radius)] object-cover md:mt-12 md:aspect-[16/9]"
        />
      )}

      {!isBlankHtml(project.bodyHtml) && (
        <section className="grid gap-4 py-12 md:grid-cols-[1fr_2fr] md:gap-12 md:py-20">
          <h2 className={eyebrow}>{ui.theProject}</h2>
          <div
            className="pc-prose max-w-2xl break-words text-base leading-relaxed [&_a]:underline [&_iframe]:aspect-video [&_iframe]:h-auto [&_iframe]:w-full [&_img]:max-w-full [&_table]:block [&_table]:overflow-x-auto"
            // Sanitised by the loader.
            dangerouslySetInnerHTML={{ __html: project.bodyHtml }}
          />
        </section>
      )}

      {gallery.length > 0 && (
        <div className={cn("grid gap-4 sm:grid-cols-2 md:gap-6", isBlankHtml(project.bodyHtml) && "mt-4 md:mt-6")}>
          {gallery.map((photo, index) => (
            <img
              key={`${photo.url}-${index}`}
              src={photo.url}
              alt={photo.alt || `${project.title} ${index + 1}`}
              loading="lazy"
              className={cn(
                "w-full rounded-[var(--pc-radius)] object-cover",
                isWide(index) ? "aspect-[3/2] sm:col-span-2" : "aspect-[4/5]"
              )}
            />
          ))}
        </div>
      )}

      {next && (
        <Link
          href={link(`/work/${next.slug}`)}
          className="group mt-16 flex items-center justify-between gap-5 border-t border-[var(--pc-border)] pt-8 md:mt-24"
        >
          <span className="min-w-0">
            <span className={cn(eyebrow, "block")}>{ui.nextProject}</span>
            <span className="pc-heading mt-2 flex items-center gap-3 text-2xl md:text-4xl">
              <span className="break-words">{next.title}</span>
              <ArrowRight
                aria-hidden="true"
                className="h-6 w-6 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
              />
            </span>
          </span>
          {next.coverUrl && (
            <img
              src={next.coverUrl}
              alt=""
              loading="lazy"
              className="aspect-[4/3] w-28 shrink-0 rounded-[var(--pc-radius)] object-cover md:w-52"
            />
          )}
        </Link>
      )}
    </article>
  );
}
