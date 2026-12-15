"use client";

import React from "react";
import { ContactBox, Mark, Photo, TwoTone } from "./parts";
import { usePortfolio } from "./usePortfolio";

export default function AboutPage() {
  const { content } = usePortfolio();
  const { about_page: about, skills, experience } = content;
  const skillItems: any[] = skills.items ?? [];
  const roles: any[] = experience.items ?? [];

  return (
    <>
      <Mark id="about_page">
        <section className="intro">
          <p className="label">{about.eyebrow}</p>
          <h1 className="h1">
            <TwoTone first={about.title} second={about.titleAccent} />
          </h1>
          <p className="intro-text">{about.intro}</p>
        </section>
      </Mark>
      <Mark id="about_page">
        <section className="story">
          <Photo className="tall" src={about.photo} alt={about.photoAlt} />
          <div className="story-text">
            <p className="label">{about.storyLabel}</p>
            <h2 className="h2">
              {about.storyTitle} <span className="tone2">{about.storyAccent}</span>
            </h2>
            {about.story1 ? <p>{about.story1}</p> : null}
            {about.story2 ? <p>{about.story2}</p> : null}
          </div>
        </section>
      </Mark>
      {skills.enabled !== false && skillItems.length > 0 ? (
        <Mark id="skills">
          <section className="skills">
            <p className="label">{skills.eyebrow}</p>
            <h2 className="h2">{skills.title}</h2>
            <div className="skill-grid">
              {skillItems.map((skill, i) => (
                <div key={i}>
                  <h3>{skill.title}</h3>
                  <p>{skill.text}</p>
                </div>
              ))}
            </div>
          </section>
        </Mark>
      ) : null}
      {experience.enabled !== false && roles.length > 0 ? (
        <Mark id="experience">
          <section className="exp">
            <p className="label">{experience.eyebrow}</p>
            <h2 className="h2">{experience.title}</h2>
            <div className="exp-list">
              {roles.map((role, i) => (
                <div key={i} className="exp-row">
                  <span className="label">{role.years}</span>
                  <h3>{role.title}</h3>
                  <p>{role.text}</p>
                </div>
              ))}
            </div>
          </section>
        </Mark>
      ) : null}
      <ContactBox />
    </>
  );
}
