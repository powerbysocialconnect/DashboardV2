"use client";

import React from "react";
import type { Project, ProjectSummary } from "@/lib/portfolio/loadProjects";
import { isBlankHtml } from "@/lib/products/sanitizeProductHtml";
import { Photo, Mark, Pill } from "./parts";
import { fromSummary, type PortfolioProject } from "./projects";
import { usePortfolio } from "./usePortfolio";

/** A project the owner added: the loader gives its text as safe HTML and its photos as a list. */
export interface LiveProject {
  project: Project;
  next: ProjectSummary | null;
}

export default function ProjectPage({ slug, live }: { slug?: string; live?: LiveProject }) {
  const { content, projects, projectLink } = usePortfolio();
  const s = content.project_page;
  const found = projects.findIndex((p) => p.slug === slug);
  const index = found < 0 ? 0 : found;
  const project: PortfolioProject | undefined = live
    ? {
        ...fromSummary(live.project),
      }
    : projects[index];
  if (!project) return null;
  const next = live
    ? live.next
      ? fromSummary(live.next)
      : null
    : projects.length > 1
      ? projects[(index + 1) % projects.length]
      : null;
  const bodyHtml = live && !isBlankHtml(live.project.bodyHtml) ? live.project.bodyHtml : "";

  return (
    <>
      <Mark id="project_page">
        <section className="proj-hero">
          <div className="proj-text">
            <p className="label">
              {s.eyebrow} / {project.category}
            </p>
            <h1 className="h1">{project.title}</h1>
            <p className="proj-sub">{project.summary}</p>
            {bodyHtml ? (
              <>
                <p className="label">{s.sectionLabel}</p>
                {/* Sanitised by the platform loader. */}
                <div className="proj-body" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
              </>
            ) : project.paragraphs.length > 0 ? (
              <>
                <p className="label">{s.sectionLabel}</p>
                <h2 className="h2 h2-s">{project.storyTitle}</h2>
                {project.paragraphs.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </>
            ) : null}
          </div>
          {project.cover.src ? <Photo className="proj-cover" src={project.cover.src} alt={project.cover.alt} /> : null}
        </section>
      </Mark>
      {project.gallery.length > 0 ? (
        <Mark id="project_page">
          <section className="gallery">
            <p className="label">{s.galleryLabel}</p>
            <h2 className="h2">{s.galleryTitle}</h2>
            <div className="gal-grid">
              {project.gallery.map((image, i) => (
                <Photo key={image.src} className={`g${(i % 4) + 1}`} src={image.src} alt={image.alt} />
              ))}
            </div>
          </section>
        </Mark>
      ) : null}
      {next ? (
        <Mark id="project_page">
          <section className="next">
            <div>
              <p className="label">{s.nextLabel}</p>
              <h2 className="h2">{next.title}</h2>
            </div>
            <Pill href={projectLink(next)} label={s.nextButton} data={s} labelKey="nextButton" />
          </section>
        </Mark>
      ) : null}
    </>
  );
}
