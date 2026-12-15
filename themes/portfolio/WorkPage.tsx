"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ContactBox, Photo } from "./parts";
import { usePortfolio } from "./usePortfolio";

export default function WorkPage() {
  const { content, projects, isEntry, projectLink } = usePortfolio();
  const s = content.work_page;
  const [filter, setFilter] = useState("");
  const categories = Array.from(new Set(projects.map((p) => p.category).filter(Boolean)));
  const shown = filter ? projects.filter((p) => p.category === filter) : projects;

  return (
    <>
      <section className="intro">
        <p className="label">{s.eyebrow}</p>
        <h1 className="h1">{s.title}</h1>
        {s.intro ? <p className="intro-text">{s.intro}</p> : null}
      </section>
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
                  {isEntry ? null : (
                    <span className="round-link">
                      <ArrowUpRight className="ic ic-sm" aria-hidden />
                    </span>
                  )}
                </div>
              </>
            );
            // Entry Website has no project pages: the card is the project.
            return isEntry ? (
              <div key={project.slug} id={project.slug} className="work-card wp">{body}</div>
            ) : (
              <Link key={project.slug} id={project.slug} className="work-card wp" href={projectLink(project)}>{body}</Link>
            );
          })}
        </div>
      </section>
      <ContactBox />
    </>
  );
}
