/**
 * Projects shown on Home, Work and Project pages.
 *
 * PLACEHOLDER: the platform has no project records yet (they are being built). The pages only
 * depend on `PortfolioProject`, so the storefront loader replaces `useProjects` alone. The sample
 * projects appear in the demo and editor preview, never on a live site.
 */
const IMG = "/themes/portfolio";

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
  sample("field-notes-press", "fieldnotes", "Field Notes Press", "Editorial"),
  sample("sundown-coffee", "sundown", "Sundown Coffee", "Brand identity"),
  sample("soft-circuit", "softcircuit", "Soft Circuit", "Art direction"),
];

const NO_PROJECTS: PortfolioProject[] = [];

// TODO(kai/portfolio-projects c4051ef): replace this placeholder with the real loaders once Sage has
// passed that branch and its migration is on the test DB: loadProjects / loadProject / pickHomeProjects /
// nextProject / projectCategories (lib/portfolio/loadProjects.ts), and register this theme's Work and
// Project views in components/portfolio/themeViews.ts (THEME_PORTFOLIO_VIEWS). Also wire the owner's
// hide toggles to the real project visibility then.
export function useProjects(isPreview: boolean): PortfolioProject[] {
  return isPreview ? SAMPLE_PROJECTS : NO_PROJECTS;
}
