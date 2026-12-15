"use client";

import React from "react";
import type { ProjectViewProps, WorkViewProps } from "@/components/portfolio/themeViews";
import ProjectPage from "./ProjectPage";
import WorkPage from "./WorkPage";

/** /work/<project> on a live site: the owner's project in the theme's own look. */
export default function PortfolioProjectView({ project, next }: ProjectViewProps) {
  return <ProjectPage live={{ project, next }} />;
}

/** /work when the owner has no page of their own at that address. The projects come from the shell. */
export function PortfolioWorkView(_props: WorkViewProps) {
  return <WorkPage />;
}
