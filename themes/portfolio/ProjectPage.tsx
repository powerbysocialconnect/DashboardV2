"use client";

import React from "react";
import { Photo, Pill } from "./parts";
import type { PortfolioProject } from "./projects";
import { usePortfolio } from "./usePortfolio";

export default function ProjectPage({ slug }: { slug?: string }) {
  const { content, projects, projectLink } = usePortfolio();
  const s = content.project_page;
  const found = projects.findIndex((p) => p.slug === slug);
  const index = found < 0 ? 0 : found;
  const project: PortfolioProject | undefined = projects[index];
  if (!project) return null;
  const next = projects.length > 1 ? projects[(index + 1) % projects.length] : null;

  return (
    <>
      <section className="proj-hero">
        <div className="proj-text">
          <p className="label">
            {s.eyebrow} / {project.category}
          </p>
          <h1 className="h1">{project.title}</h1>
          <p className="proj-sub">{project.summary}</p>
          {project.paragraphs.length > 0 ? (
            <>
              <p className="label">{s.sectionLabel}</p>
              <h2 className="h2 h2-s">{project.storyTitle}</h2>
              {project.paragraphs.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </>
          ) : null}
        </div>
        <Photo className="proj-cover" src={project.cover.src} alt={project.cover.alt} />
      </section>
      {project.gallery.length > 0 ? (
        <section className="gallery">
          <p className="label">{s.galleryLabel}</p>
          <h2 className="h2">{s.galleryTitle}</h2>
          <div className="gal-grid">
            {project.gallery.map((image, i) => (
              <Photo key={image.src} className={`g${(i % 4) + 1}`} src={image.src} alt={image.alt} />
            ))}
          </div>
        </section>
      ) : null}
      {next ? (
        <section className="next">
          <div>
            <p className="label">{s.nextLabel}</p>
            <h2 className="h2">{next.title}</h2>
          </div>
          <Pill href={projectLink(next)} label={s.nextButton} />
        </section>
      ) : null}
    </>
  );
}
