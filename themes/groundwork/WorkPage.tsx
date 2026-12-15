"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import Lightbox from "./Lightbox";
import { ContactBox, Mark, Photo } from "./parts";
import type { PortfolioProject } from "./projects";
import { usePortfolio } from "./usePortfolio";

export default function WorkPage() {
  const { content, projects, projectPages, projectLink } = usePortfolio();
  const s = content.work_page;
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<PortfolioProject | null>(null);
  const categories = Array.from(new Set(projects.map((p) => p.category).filter(Boolean)));
  const shown = filter ? projects.filter((p) => p.category === filter) : projects;

  return (
    <>
      <Mark id="work_page">
        <section className="intro">
          <p className="label">{s.eyebrow}</p>
          <h1 className="h1">{s.title}</h1>
          {s.intro ? <p className="intro-text">{s.intro}</p> : null}
        </section>
      </Mark>
      <Mark id="work_page">
        <section className="work-page">
          {categories.length > 1 ? (
            <div className="chips" role="group" aria-label="Filter">
              {["", ...categories].map((category) => (
                <button
                  key={category || "all"}
                  type="button"
                  className={`chip-btn ${filter === category ? "on" : ""}`}
                  aria-pressed={filter === category}
                  onClick={() => setFilter(category)}
                >
                  {category || s.filterAll}
                </button>
              ))}
            </div>
          ) : null}
          {projects.length === 0 ? <p className="work-empty">{s.emptyText}</p> : null}
          <div className="grid-2">
            {shown.map((project) => {
              const body = (
                <>
                  <Photo src={project.listImage.src} alt={project.listImage.alt} />
                  <div className="work-meta">
                    <div>
                      <h3>{project.title}</h3>
                      <p>{project.category}</p>
                    </div>
                    {projectPages ? (
                      <span className="round-link">
                        <ArrowUpRight className="ic ic-sm" aria-hidden />
                      </span>
                    ) : null}
                  </div>
                </>
              );
              // Without project pages the card opens the pictures in a lightbox.
              return !projectPages ? (
                <button
                  key={project.slug}
                  type="button"
                  id={project.slug}
                  className="work-card wp work-card-btn"
                  aria-haspopup="dialog"
                  onClick={() => setOpen(project)}
                >
                  {body}
                </button>
              ) : (
                <Link key={project.slug} id={project.slug} className="work-card wp" href={projectLink(project)}>{body}</Link>
              );
            })}
          </div>
        </section>
      </Mark>
      {open ? (
        <Lightbox
          title={open.title}
          caption={open.category}
          images={open.gallery.length > 0 ? [open.cover, ...open.gallery] : [open.cover]}
          labels={{ close: s.closeLabel, previous: s.previousLabel, next: s.nextLabel }}
          onClose={() => setOpen(null)}
        />
      ) : null}
      <ContactBox />
    </>
  );
}
