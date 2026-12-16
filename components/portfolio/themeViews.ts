import type { ComponentType } from "react";
import PortfolioProjectView, { PortfolioWorkView } from "@/themes/groundwork/views";
import PainterProjectView, { PainterWorkView } from "@/themes/painter/views";
import type { Project, ProjectSummary } from "@/lib/portfolio/loadProjects";

export interface ProjectViewProps {
  project: Project;
  /** The project after this one (wraps round); null when there is only one. */
  next: ProjectSummary | null;
}

export interface WorkViewProps {
  projects: ProjectSummary[];
  categories: string[];
  /** False when project pages are off for the plan: cards show without a link. */
  linked?: boolean;
}

/**
 * A theme that wants its own look for /work and /work/<slug> registers client components here,
 * keyed by theme code. Themes without an entry get the default views.
 */
export const THEME_PORTFOLIO_VIEWS: Record<
  string,
  { Project?: ComponentType<ProjectViewProps>; Work?: ComponentType<WorkViewProps> }
> = {
  groundwork: { Project: PortfolioProjectView, Work: PortfolioWorkView },
  "painter": { Project: PainterProjectView, Work: PainterWorkView },
  portfolio: { Project: PortfolioProjectView, Work: PortfolioWorkView },
};
