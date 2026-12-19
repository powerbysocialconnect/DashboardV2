"use client";

import React from "react";
import { BannerSection, HeadingWithAccent, Mark, PillarIcon, ReviewsSection } from "./parts";
import { useFold } from "./useFold";

export default function AboutPage() {
  const { content } = useFold();
  const {
    about_hero: hero,
    about_story: story,
    about_team: team,
    about_pillars: pillars,
    about_gallery: gallery,
  } = content;

  const stats: Array<{ number?: string; label?: string }> = Array.isArray(story.stats)
    ? story.stats.filter((s: any) => s?.number || s?.label)
    : [];
  const members: Array<{ photo?: string; name?: string; role?: string; bio?: string }> = Array.isArray(team.members)
    ? team.members.filter((m: any) => m?.name)
    : [];
  const pillarItems: Array<{ icon?: string; title?: string; text?: string }> = Array.isArray(pillars.items)
    ? pillars.items.filter((p: any) => p?.title || p?.text)
    : [];
  const galleryItems: Array<{ image?: string; alt?: string }> = Array.isArray(gallery.items)
    ? gallery.items.filter((g: any) => g?.image)
    : [];

  return (
    <>
      {hero?.enabled !== false ? (
        <Mark id="about_hero">
          <section className="page-hero">
            <div className="wrap hero-split">
              <div>
                {hero.eyebrow ? <p className="eyebrow">{hero.eyebrow}</p> : null}
                <h1>
                  {hero.title} {hero.titleAccent ? <em>{hero.titleAccent}</em> : null}
                </h1>
                {hero.lede ? <p className="lede">{hero.lede}</p> : null}
              </div>
              {hero.image ? (
                <div className="hero-photo">
                  <img src={hero.image} alt={hero.imageAlt ?? ""} loading="eager" />
                </div>
              ) : null}
            </div>
          </section>
        </Mark>
      ) : null}

      {story?.enabled !== false ? (
        <Mark id="about_story">
          <section className="sec sec--story">
            <div className="wrap">
              {story.eyebrow ? <p className="eyebrow">{story.eyebrow}</p> : null}
              <HeadingWithAccent title={story.title} accent={story.titleAccent} />
              {story.text1 || story.text2 ? (
                <div className="story-grid" style={{ marginTop: 20 }}>
                  {story.text1 ? <p>{story.text1}</p> : null}
                  {story.text2 ? <p>{story.text2}</p> : null}
                </div>
              ) : null}
              {stats.length > 0 ? (
                <>
                  <ul className="stats">
                    {stats.map((st, idx) => (
                      <li key={idx} className="stat">
                        <div className="stat-num">{st.number}</div>
                        <div className="stat-label">{st.label}</div>
                      </li>
                    ))}
                  </ul>
                  {story.statsNote ? <p className="stats-note">{story.statsNote}</p> : null}
                </>
              ) : null}
            </div>
          </section>
        </Mark>
      ) : null}

      {team?.enabled !== false && members.length > 0 ? (
        <Mark id="about_team">
          <section className="sec sec--oat">
            <div className="wrap">
              {team.eyebrow ? <p className="eyebrow">{team.eyebrow}</p> : null}
              <HeadingWithAccent title={team.title} accent={team.titleAccent} />
              <div className="team-grid" style={{ marginTop: 20 }}>
                {members.map((m, idx) => (
                  <figure key={idx} className="team">
                    <div className="ph">{m.photo ? <img src={m.photo} alt={m.name ?? ""} loading="lazy" /> : null}</div>
                    <h3>{m.name}</h3>
                    {m.role ? <p className="role">{m.role}</p> : null}
                    {m.bio ? <p className="role">{m.bio}</p> : null}
                  </figure>
                ))}
              </div>
            </div>
          </section>
        </Mark>
      ) : null}

      {pillars?.enabled !== false ? (
        <Mark id="about_pillars">
          <section className="sec sec--cocoa">
            <div className="wrap">
              {pillars.eyebrow ? <p className="eyebrow">{pillars.eyebrow}</p> : null}
              <HeadingWithAccent title={pillars.title} accent={pillars.titleAccent} />
              {pillarItems.length > 0 ? (
                <div className="pillars" style={{ marginTop: 24 }}>
                  {pillarItems.map((item, idx) => (
                    <div key={idx} className="pillar">
                      <span className="no">
                        <PillarIcon name={item.icon} />
                        <span>{String(idx + 1).padStart(2, "0")}</span>
                      </span>
                      <h3>{item.title}</h3>
                      {item.text ? <p>{item.text}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </section>
        </Mark>
      ) : null}

      {gallery?.enabled !== false ? (
        <Mark id="about_gallery">
          <section className="sec sec--almond" id="gallery">
            <div className="wrap">
              {gallery.eyebrow ? <p className="eyebrow">{gallery.eyebrow}</p> : null}
              <HeadingWithAccent title={gallery.title} accent={gallery.titleAccent} />
              {galleryItems.length > 0 ? (
                <div className="gallery gallery--eight" style={{ marginTop: 20 }}>
                  {galleryItems.map((item, idx) => (
                    <figure key={idx}>
                      <img src={item.image} alt={item.alt ?? ""} loading="lazy" />
                    </figure>
                  ))}
                </div>
              ) : null}
            </div>
          </section>
        </Mark>
      ) : null}

      <ReviewsSection />
      <BannerSection id="about_banner" />
    </>
  );
}
