"use client";

import React from "react";
import type { ProjectViewProps, WorkViewProps } from "@/components/portfolio/themeViews";
import ProjectPage from "./ProjectPage";
import WorkPage from "./WorkPage";

/** /work/<project> on a live site: the owner's project in the Plumber theme's own look. */
export default function PlumberProjectView(props: ProjectViewProps) {
  return <ProjectPage {...props} />;
}

/** /work when the owner has no page of their own at that address. The projects come from the shell. */
export function PlumberWorkView(_props: WorkViewProps) {
  return <WorkPage />;
}
