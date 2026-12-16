"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, ArrowRight } from "lucide-react";
import Lightbox from "./Lightbox";
import LatestPostsBand from "./LatestPostsBand";
import CtaBand from "./CtaBand";
import { Mark } from "./parts";
import type { PainterProject } from "./projects";
import { usePainter } from "./usePainter";

export default function WorkPage() {
  const { content, projects, isSampleProjects, isPreview, projectPages, projectLink } = usePainter();
  const s = content.work_page ?? {};
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<PainterProject | null>(null);
  const [split, setSplit] = useState(50);

  const categories = Array.from(new Set(projects.map((p) => p.category).filter(Boolean)));
  const shown = filter ? projects.filter((p) => p.category === filter) : projects;

  const beforePhoto = String(s.beforePhoto || "/themes/painter/projects/before-after/hallway-before.webp");
  const afterPhoto = String(s.afterPhoto || "/themes/painter/projects/before-after/hallway-after.webp");
  const beforeLabel = String(s.beforeLabel || "Before");
  const afterLabel = String(s.afterLabel || "After");

  return (
    <>
      <Mark id="work_page">
        <section className="ao-section ao-work-head">
          <div className="ao-wrap">
            {s.eyebrow ? <p className="ao-mono">{String(s.eyebrow)}</p> : null}
            {s.title ? <h1 className="ao-display ao-h1">{String(s.title)}</h1> : null}
            {s.intro ? <p className="ao-work-intro">{String(s.intro)}</p> : null}

            <div className="ao-ba-block">
              <div className="ao-ba-frame">
                <img
                  src={afterPhoto}
                  alt={String(s.afterAlt || afterLabel)}
                  className="ao-ba-img"
                />
                <div className="ao-ba-before-wrap" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
                  <img
                    src={beforePhoto}
                    alt={String(s.beforeAlt || beforeLabel)}
                    className="ao-ba-img"
                  />
                </div>
                <span className="ao-ba-badge ao-ba-badge--left">{beforeLabel}</span>
                <span className="ao-ba-badge ao-ba-badge--right">{afterLabel}</span>
                <div className="ao-ba-divider" style={{ left: `${split}%` }} aria-hidden="true">
                  <span className="ao-ba-handle">
                    <ArrowLeftRight size={16} aria-hidden />
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={split}
                  onChange={(e) => setSplit(Number(e.target.value))}
                  className="ao-ba-range"
                  aria-label="Before and after comparison"
                />
              </div>

              <div className="ao-ba-caption">
                {isSampleProjects && !isPreview ? <p className="ao-mono">Sample project</p> : null}
                {s.featuredEyebrow ? <p className="ao-mono">{String(s.featuredEyebrow)}</p> : null}
                {s.featuredTitle ? <h2 className="ao-display ao-h2">{String(s.featuredTitle)}</h2> : null}
                {s.featuredBody ? <p className="ao-ba-body">{String(s.featuredBody)}</p> : null}
              </div>
            </div>

            <div className="ao-explore-head">
              {isSampleProjects && !isPreview ? <p className="ao-mono">Sample projects</p> : null}
              {s.exploreTitle ? <h2 className="ao-display ao-h2">{String(s.exploreTitle)}</h2> : null}

              {categories.length > 1 ? (
                <div className="ao-filter-row" role="group" aria-label="Filter projects">
                  {["", ...categories].map((category) => {
                    const active = filter === category;
                    return (
                      <button
                        key={category || "all"}
                        type="button"
                        className={`ao-filter-pill ${active ? "is-active" : ""}`}
                        aria-pressed={active}
                        onClick={() => setFilter(category)}
                      >
                        {category || String(s.filterAll || "All")}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {projects.length === 0 ? <p className="ao-work-empty">{String(s.emptyText ?? "")}</p> : null}

            <div className="ao-grid-3 ao-projects-grid">
              {shown.map((project) => {
                const sub = [project.category, project.summary].filter(Boolean).join(" · ");
                const inner = (
                  <>
                    <div className="ao-card-media">
                      {project.listImage.src ? (
                        <img src={project.listImage.src} alt={project.listImage.alt || project.title} loading="lazy" />
                      ) : null}
                    </div>
                    <h3 className="ao-display ao-card-title">{project.title}</h3>
                    <div className="ao-card-foot">
                      <p className="ao-card-desc">{sub}</p>
                      <ArrowRight size={16} className="ao-card-arrow" aria-hidden />
                    </div>
                  </>
                );

                return !projectPages ? (
                  <button
                    key={project.slug}
                    type="button"
                    id={project.slug}
                    className="ao-photo-card ao-photo-card--btn"
                    aria-haspopup="dialog"
                    onClick={() => setOpen(project)}
                  >
                    {inner}
                  </button>
                ) : (
                  <Link key={project.slug} id={project.slug} className="ao-photo-card" href={projectLink(project)}>
                    {inner}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </Mark>

      {open ? (
        <Lightbox
          title={open.title}
          caption={open.category}
          images={open.gallery.length > 0 ? [open.cover, ...open.gallery] : [open.cover]}
          labels={{
            close: String(s.closeLabel || "Close"),
            previous: String(s.previousLabel || "Previous picture"),
            next: String(s.nextLabel || "Next picture"),
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}

      <LatestPostsBand />
      <CtaBand />
    </>
  );
}
