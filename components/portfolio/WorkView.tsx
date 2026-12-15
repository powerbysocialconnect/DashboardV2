"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { cn } from "@/lib/utils";
import type { WorkViewProps } from "./themeViews";

export default function WorkView({ projects, categories, linked = true }: WorkViewProps) {
  const link = useStoreLink();
  const ui = useUIStrings();
  const [chosen, setChosen] = useState<string | null>(null);
  const shown = chosen
    ? projects.filter((p) => p.category.toLowerCase() === chosen.toLowerCase())
    : projects;

  const chip = (label: string, value: string | null) => (
    <button
      key={value ?? ""}
      type="button"
      aria-pressed={chosen === value}
      onClick={() => setChosen(value)}
      className={cn(
        "min-h-11 rounded-full border px-5 text-sm font-medium transition-colors",
        chosen === value
          ? "border-[var(--pc-text)] bg-[var(--pc-text)] text-[var(--pc-bg)]"
          : "border-[var(--pc-border)] hover:border-[var(--pc-text)]"
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 md:py-16">
      <h1 className="pc-heading text-4xl md:text-6xl">{ui.work}</h1>
      {categories.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-2">
          {chip(ui.allWork, null)}
          {categories.map((category) => chip(category, category))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="mt-10 text-[var(--pc-muted)]">{ui.noProjects}</p>
      ) : (
        <ul className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2">
          {shown.map((project) => (
            <li key={project.id}>
              <Card href={linked ? link(`/work/${project.slug}`) : null}>
                <span className="block overflow-hidden rounded-[var(--pc-radius)]">
                  <img
                    src={project.coverUrl}
                    alt=""
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
                  />
                </span>
                <span className="pc-heading mt-4 block break-words text-2xl">{project.title}</span>
                {project.subtitle && (
                  <span className="mt-1 block text-[var(--pc-muted)]">{project.subtitle}</span>
                )}
                {project.category && (
                  <span className="mt-3 block text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)]">
                    {project.category}
                  </span>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Card({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href) return <div className="block">{children}</div>;
  return (
    <Link href={href} className="group block">
      {children}
    </Link>
  );
}
