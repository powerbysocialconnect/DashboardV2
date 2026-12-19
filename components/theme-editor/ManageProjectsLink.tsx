"use client";

import React from "react";
import { ExternalLink } from "lucide-react";
import {
  MANAGE_PROJECTS_HINT,
  MANAGE_PROJECTS_HREF,
  PROJECTS_OPENED_EVENT,
} from "@/lib/theme-editor/manageProjects";

/** A full-width button that opens Dashboard > Projects in a new tab, with one line saying why. */
export function ManageProjectsLink() {
  return (
    <div className="mb-4 space-y-2" data-testid="manage-projects">
      <a
        href={MANAGE_PROJECTS_HREF}
        target="_blank"
        rel="noopener"
        onClick={() => window.dispatchEvent(new Event(PROJECTS_OPENED_EVENT))}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Manage projects
        <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
      <p className="text-xs leading-snug text-muted-foreground">{MANAGE_PROJECTS_HINT}</p>
    </div>
  );
}
