/**
 * Projects shown on Home, Work and Project pages. The owner's own projects come from the platform
 * (`useStorefront().projects`). Until there is one, the sample projects show on every site (founder
 * rule, 15 Dec 2026: all sites come with sample data). They open in the picture viewer, never a project page.
 */
import { useMemo } from "react";
import type { ProjectSummary } from "@/lib/portfolio/loadProjects";
const IMG = "/themes/painter";

export interface PainterImage {
  src: string;
  alt: string;
}

export interface PainterProject {
  slug: string;
  title: string;
  category: string;
  summary: string;
  storyTitle: string;
  paragraphs: string[];
  /** Card picture on Home. */
  homeImage: PainterImage;
  /** Card picture on the Work page. */
  listImage: PainterImage;
  cover: PainterImage;
  gallery: PainterImage[];
}

const galleryPic = (file: string, alt: string): PainterImage => ({
  src: `${IMG}/projects/gallery/${file}.webp`,
  alt,
});

function sample(slug: string, file: string, title: string, category: string, summary: string): PainterProject {
  const img = galleryPic(file, title);
  return {
    slug,
    title,
    category,
    summary,
    storyTitle: title,
    paragraphs: [],
    homeImage: img,
    listImage: img,
    cover: img,
    gallery: [],
  };
}

export const SAMPLE_PROJECTS: PainterProject[] = [
  sample("hallway-details", "navy-hallway", "A hallway with its details back", "Interior", "Painted panelling and stairs"),
  sample("ochre-study", "ochre-study", "An ochre study", "Interior", "Walls and woodwork"),
  sample("bay-windows-deep-blue", "blue-bay-window", "Bay windows in deep blue", "Exterior", "Timber window frames"),
  sample("botanical-dining-room", "floral-dining", "A botanical dining room", "Wallpaper", "Fine floral repeat"),
  sample("quieter-kitchen-palette", "sage-kitchen", "A quieter kitchen palette", "Interior", "Painted cabinetry"),
  sample("limewashed-reading-nook", "limewashed-nook", "A limewashed reading nook", "Interior", "Wall finish"),
];

/** A project the owner added in the dashboard. The list carries the cover and the gallery; the project text loads on the project page. */
export function fromSummary(p: ProjectSummary): PainterProject {
  const image = { src: p.coverUrl, alt: p.title };
  return {
    slug: p.slug,
    title: p.title,
    category: p.category,
    summary: p.subtitle,
    storyTitle: "",
    paragraphs: [],
    homeImage: image,
    listImage: image,
    cover: image,
    gallery: (p.gallery ?? [])
      .filter((g) => g.url !== p.coverUrl)
      .map((g, i) => ({ src: g.url, alt: g.alt || `${p.title} ${i + 1}` })),
  };
}

/** The owner's projects. Once there is any real visible project, only theirs show, even without a cover (a plain tile stands in). The sample projects show only when there are none. */
export function pickProjects(real: ProjectSummary[] = []): { projects: PainterProject[]; isSample: boolean } {
  return real.length > 0
    ? { projects: real.map(fromSummary), isSample: false }
    : { projects: SAMPLE_PROJECTS, isSample: true };
}

export function useProjects(real: ProjectSummary[] = []): { projects: PainterProject[]; isSample: boolean } {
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
