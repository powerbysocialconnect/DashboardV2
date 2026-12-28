/**
 * Projects shown on Home, Work and Project pages. The owner's own projects come from the platform
 * (`useStorefront().projects`). Until there is one, the sample projects show on every site (founder
 * rule, 15 Dec 2026: all sites come with sample data). They open in the picture viewer, never a project page.
 */
import { useMemo } from "react";
import type { ProjectSummary } from "@/lib/portfolio/loadProjects";
const IMG = "/themes/groundwork";

export interface PortfolioImage {
  src: string;
  alt: string;
}

export interface PortfolioProject {
  slug: string;
  title: string;
  category: string;
  summary: string;
  storyTitle: string;
  paragraphs: string[];
  /** Card picture on Home. */
  homeImage: PortfolioImage;
  /** Card picture on the Work page. */
  listImage: PortfolioImage;
  cover: PortfolioImage;
  gallery: PortfolioImage[];
}

const picture = (file: string, alt: string): PortfolioImage => ({ src: `${IMG}/${file}.jpg`, alt });

function sample(slug: string, file: string, title: string, category: string): PortfolioProject {
  return {
    slug,
    title,
    category,
    summary: "A sample project for the demo.",
    storyTitle: "A fresh look.",
    paragraphs: [],
    homeImage: picture(file, title),
    listImage: picture(`work-${file}`, title),
    cover: picture(file, title),
    gallery: [],
  };
}

export const SAMPLE_PROJECTS: PortfolioProject[] = [
  {
    ...sample("low-tide", "lowtide", "Low Tide", "Packaging"),
    summary: "A crisp new look for a sparkling drinks concept.",
    paragraphs: [
      "Low Tide is a concept for a sparkling drink with a simple brief: feel refreshing before someone even opens the can.",
      "Cobalt blue and a cream curve give the range a clear shelf presence. A simple circle ties the cans together, and a cobalt tray lets the design show through.",
    ],
    cover: picture("lowtide-cover", "Low Tide cans"),
    gallery: [
      picture("lowtide-g1", "Can detail"),
      picture("lowtide-g2", "Can with glass"),
      picture("lowtide-g3", "Cans in a tray"),
      picture("lowtide-g4", "Two cans"),
    ],
  },
  sample("fieldline-press", "fieldline", "Fieldline Press", "Editorial"),
  sample("sundown-coffee", "sundown", "Sundown Coffee", "Brand identity"),
  sample("soft-circuit", "softcircuit", "Soft Circuit", "Art direction"),
];

/** A project the owner added in the dashboard. The list carries the cover and the gallery; the project text loads on the project page. */
export function fromSummary(p: ProjectSummary): PortfolioProject {
  const image = { src: p.coverUrl, alt: p.title };
  // A sample project that still has its sample cover keeps the demo's own photos on Home and in the list.
  const sample = SAMPLE_PROJECTS.find((s) => s.slug === p.slug && (s.cover.src === p.coverUrl || s.homeImage.src === p.coverUrl));
  return {
    slug: p.slug,
    title: p.title,
    category: p.category,
    summary: p.subtitle,
    storyTitle: "",
    paragraphs: [],
    homeImage: sample ? { ...sample.homeImage, alt: p.title } : image,
    listImage: sample ? { ...sample.listImage, alt: p.title } : image,
    cover: image,
    gallery: (p.gallery ?? [])
      .filter((g) => g.url !== p.coverUrl)
      .map((g, i) => ({ src: g.url, alt: g.alt || `${p.title} ${i + 1}` })),
  };
}

/** The owner's projects. Once there is any real visible project, only theirs show, even without a cover (a plain tile stands in). The sample projects show only when there are none. */
export function pickProjects(real: ProjectSummary[] = []): { projects: PortfolioProject[]; isSample: boolean } {
  return real.length > 0
    ? { projects: real.map(fromSummary), isSample: false }
    : { projects: SAMPLE_PROJECTS, isSample: true };
}

export function useProjects(real: ProjectSummary[] = []): { projects: PortfolioProject[]; isSample: boolean } {
  return useMemo(() => pickProjects(real), [real]);
}

/** How many projects the home page "Selected work" shows: 4, 8 or all. Anything else falls back to 4 (the demo). */
export function homeProjectCount(setting: unknown): number {
  const v = String(setting ?? "").trim().toLowerCase();
  if (v === "all") return Number.POSITIVE_INFINITY;
  if (v === "8") return 8;
  return 4;
}

/** The visible projects (already in the owner's saved order) the home page shows. */
export function homeProjects<T>(projects: T[], setting: unknown): T[] {
  const n = homeProjectCount(setting);
  return Number.isFinite(n) ? projects.slice(0, n) : projects.slice();
}
