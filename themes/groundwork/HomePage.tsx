"use client";

import { aboutButton } from "./menu";
import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { CLIENT_MARKS, ContactBox, Mark, Photo, Pill, TwoTone, SocialAnchor, useSocials } from "./parts";
import { homePartOrder, type HomePartId } from "./homeOrder";
import { PAGE_PATHS, usePortfolio } from "./usePortfolio";
import { homeProjects } from "./projects";
import { isBookPath } from "@/lib/bookings/live";
import PostCard from "@/components/blog/PostCard";
import { latestPostsSpans, latestPostsView } from "@/lib/blog/latestPosts";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";

/** The longest word (or hyphen part) of the name fills the column, up to the design size. */
function HeroName({ first, last }: { first: string; last: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const h = ref.current;
    if (!h) return;
    const fit = () => {
      const column = h.parentElement?.clientWidth || h.closest<HTMLElement>(".hero")?.clientWidth;
      if (!column) return;
      const max = parseFloat(getComputedStyle(h).getPropertyValue("--name-max")) || 112;
      h.style.setProperty("--fs", "100px");
      let widest = 0;
      h.querySelectorAll(":scope > span").forEach((span) => {
        (span.textContent || "").split(/(?<=-)/).forEach((part) => {
          const probe = document.createElement("span");
          probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap";
          probe.textContent = part;
          h.appendChild(probe);
          widest = Math.max(widest, probe.getBoundingClientRect().width);
          h.removeChild(probe);
        });
      });
      if (widest) h.style.setProperty("--fs", `${Math.min(max, (100 * column * 0.99) / widest).toFixed(1)}px`);
    };
    fit();
    document.fonts?.ready.then(fit);
    // Refit when the column changes size (editor Desktop/Phone switch, panel resize)
    // and when a font finishes loading (owner picks a new heading font in the editor).
    let lastWidth = 0;
    const ro =
      typeof ResizeObserver !== "undefined" && h.parentElement
        ? new ResizeObserver((entries) => {
            const w = Math.round(entries[0]?.contentRect.width || 0);
            if (w && w !== lastWidth) {
              lastWidth = w;
              fit();
            }
          })
        : null;
    if (ro && h.parentElement) ro.observe(h.parentElement);
    document.fonts?.addEventListener?.("loadingdone", fit);
    window.addEventListener("resize", fit);
    return () => {
      ro?.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", fit);
      window.removeEventListener("resize", fit);
    };
  }, [first, last]);

  // First-paint size (before the script above runs): the longest word sets the
  // size in CSS, so the name never runs under the photo while the page loads.
  const longest = Math.max(
    1,
    ...`${first} ${last}`.split(/[\s-]+/).map((w) => w.length)
  );

  return (
    <h1 className="hero-name" ref={ref} style={{ ["--chars" as string]: longest } as React.CSSProperties}>
      <span className="n1">{first}</span> <span className="n2 tone2">{last}</span>
    </h1>
  );
}

/**
 * The Home page parts, drawn in the order the owner saved in the editor (`order` is the section
 * ids as the storefront passes them). Each part keeps its own show or hide rule.
 */
export default function HomePage({ order }: { order?: readonly unknown[] | null }) {
  const { content, projects, posts, store, isPreview, isEntry, link, projectLink } = usePortfolio();
  const { themeCode } = useStorefront();
  const { hero, clients, about_intro: about, selected_work: work, services, band, reviews } = content;
  const clientItems: any[] = clients.items ?? [];
  const reviewItems: any[] = reviews.items ?? [];
  const serviceItems: any[] = services.items ?? [];
  const socials = useSocials({ instagram: hero.instagramUrl, linkedin: hero.linkedinUrl });
  const stats: any[] = !isEntry && band.showStats !== false ? band.stats ?? [] : [];
  const servicesLink = link("/services") || link("/contact");
  // The About button falls back to Contact, with the contact box's wording, while About is not published.
  // A button to the booking page hides with the bookings instead.
  const aboutAction = aboutButton({
    aboutHref: link(about.buttonUrl),
    contactHref: isBookPath(about.buttonUrl) ? "" : link("/contact"),
    label: about.buttonLabel,
    contactLabel: content.cta.buttonLabel,
  });
  const featured = homeProjects(projects, work.limit);
  const slots = ["g-a", "g-b", "g-c", "g-d"];
  const latest = content.latest_posts;
  const latestView = latestPostsView({
    posts,
    setting: latest.limit,
    order: latest.order,
    chosen: latest.chosen,
    planName: store?.current_plan_name,
    isPreview,
    themeCode,
  });

  const parts: Record<HomePartId, React.ReactNode> = {
    hero: (
      <Mark id="hero">
        <section className="hero">
          <div className="hero-left">
            <p className="label">{hero.eyebrow}</p>
            <HeroName first={hero.firstName} last={hero.lastName} />
            <p className="hero-intro">{hero.intro}</p>
            <Pill href={link(hero.buttonUrl)} label={hero.buttonLabel} data={hero} labelKey="buttonLabel" tone="accent" arrow="right" />
          </div>
          <div className="hero-photo">
            <Photo className="portrait" src={hero.photo} alt={hero.photoAlt} />
            {hero.showSocials !== false && socials.length > 0 ? (
              <div className={socials.length > 5 ? "socials socials-row" : "socials"}>
                {socials.map((social) => (
                  <SocialAnchor key={social.key} social={social} className="social-btn" />
                ))}
              </div>
            ) : null}
            {hero.showAvailability !== false && hero.availability ? (
              <p className="avail">
                <span className="dot" />
                <span>{hero.availability}</span>
              </p>
            ) : null}
          </div>
          <div className="hero-right">
            <h2 className="hero-role">
              {hero.role1}
              <br />
              {hero.role2}
            </h2>
            <p className="hero-where">
              <strong>{hero.basedIn}</strong>
              <br />
              <span>{hero.reach}</span>
            </p>
            {hero.tags ? (
              <p className="chip">
                <ArrowUpRight className="ic ic-xs" aria-hidden />
                <span>{hero.tags}</span>
              </p>
            ) : null}
          </div>
        </section>
      </Mark>
    ),

    clients: !isEntry && clients.enabled !== false && clientItems.length > 0 ? (
      <Mark id="clients">
        <section className="clients">
          <p className="label">{clients.label}</p>
          <ul>
            {clientItems.map((client, i) => {
              const Mark = CLIENT_MARKS[client.icon];
              return (
                <li key={i} className={`client ${client.capitals ? "uc" : "lc"}`}>
                  {client.logo ? (
                    <img className="client-logo" src={client.logo} alt={client.name} />
                  ) : (
                    <>
                      {Mark ? <Mark className="ic" /> : null}
                      <span>{client.name}</span>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </Mark>
    ) : null,

    about_intro: about.enabled !== false ? (
      <Mark id="about_intro">
        <section className="split about-split">
          <div className="split-text">
            <p className="label">{about.eyebrow}</p>
            <h2 className="h2">
              <TwoTone first={about.title} second={about.titleAccent} />
            </h2>
            <p className="lede">{about.text}</p>
            {aboutAction ? <Pill href={aboutAction.href} label={aboutAction.label} data={about} labelKey="buttonLabel" /> : null}
          </div>
          <Photo className="wide" src={about.photo} alt={about.photoAlt} />
        </section>
      </Mark>
    ) : null,

    selected_work: work.enabled !== false && featured.length > 0 ? (
      <Mark id="selected_work">
        <section className="work-home">
          <div className="sec-head">
            <div>
              <p className="label">{work.eyebrow}</p>
              <h2 className="h2">{work.title}</h2>
            </div>
            <span className="head-pill">
              <Pill href={link("/work")} label={work.buttonLabel} data={work} labelKey="buttonLabel" arrow="right" />
            </span>
          </div>
          <div className="grid-4">
            {featured.map((project, i) => (
              <Link key={project.slug} className={`work-card ${slots[i % 4]}${i === featured.length - 1 && i % 2 === 0 ? " g-solo" : ""}`} href={projectLink(project)}>
                <Photo src={project.homeImage.src} alt={project.homeImage.alt} />
                <div className="work-meta">
                  <div>
                    <h3>{project.title}</h3>
                    <p>{project.category}</p>
                  </div>
                  <span className="round-link">
                    <ArrowUpRight className="ic ic-sm" aria-hidden />
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <div className="work-more">
            <Pill href={link("/work")} label={work.buttonLabel} data={work} labelKey="buttonLabel" arrow="right" />
          </div>
        </section>
      </Mark>
    ) : null,

    services: services.enabled !== false && serviceItems.length > 0 ? (
      <Mark id="services">
        <section className="svc-home">
          <p className="label">{services.eyebrow}</p>
          <h2 className="h2">{services.title}</h2>
          <div className="svc-grid">
            {serviceItems.map((service, i) => {
              const body = (
                <>
                  <div className="svc-top">
                    <h3>{service.title}</h3>
                    {servicesLink ? <ArrowUpRight className="ic ic-sm" aria-hidden /> : null}
                  </div>
                  <p>{service.text}</p>
                </>
              );
              return servicesLink ? (
                <Link key={i} className="svc" href={servicesLink}>{body}</Link>
              ) : (
                <div key={i} className="svc">{body}</div>
              );
            })}
          </div>
        </section>
      </Mark>
    ) : null,

    band: band.enabled !== false ? (
      <Mark id="band">
        <section className="band">
          <div className="band-in">
            <div className="band-text">
              <p className="label label-lime">{band.eyebrow}</p>
              <h2 className="h2">
                <TwoTone first={band.title} second={band.titleAccent} tone="tone2d" />
              </h2>
              {stats.length > 0 ? (
                <dl className="stats">
                  {stats.map((stat, i) => (
                    <div key={i}>
                      <dt>{stat.value}</dt>
                      <dd>{stat.label}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
            <Photo className="band-photo" src={band.photo} alt={band.photoAlt} />
          </div>
        </section>
      </Mark>
    ) : null,

    reviews: !isEntry && reviews.enabled !== false && reviewItems.length > 0 ? (
      <Mark id="reviews">
        <section className="reviews">
          <p className="label">{reviews.eyebrow}</p>
          <h2 className="h2">{reviews.title}</h2>
          <div className="rev-grid">
            {reviewItems.map((review, i) => (
              <figure key={i} className="rev">
                <blockquote>{review.quote}</blockquote>
                <figcaption>{review.by}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      </Mark>
    ) : null,

    latest_posts: latest.enabled !== false && latestView.show ? (
      <Mark id="latest_posts">
        <section className="posts-home">
          <div className="sec-head">
            <div>
              <p className="label">{latest.eyebrow}</p>
              <h2 className="h2">{latest.title}</h2>
              {latest.intro ? <p className="posts-intro">{latest.intro}</p> : null}
            </div>
            <span className="head-pill">
              <Pill href={link(PAGE_PATHS.blog)} label={latest.buttonLabel} data={latest} labelKey="buttonLabel" arrow="right" />
            </span>
          </div>
          {latestView.note && !store?.isShowcase ? (
            <p className="posts-note" role="note">
              {latestView.note}
            </p>
          ) : null}
          <ul className="posts-grid">
            {latestView.posts.map((post, i) => (
              <li key={post.id} data-span={latestPostsSpans(latestView.posts.length)[i]} data-cover={post.coverUrl ? "1" : undefined}>
                <PostCard post={post} />
              </li>
            ))}
          </ul>
          <div className="work-more">
            <Pill href={link(PAGE_PATHS.blog)} label={latest.buttonLabel} data={latest} labelKey="buttonLabel" arrow="right" />
          </div>
        </section>
      </Mark>
    ) : null,

    cta: <ContactBox />,
  };

  return (
    <>
      {homePartOrder(order).map((id) => (
        <React.Fragment key={id}>{parts[id]}</React.Fragment>
      ))}
    </>
  );
}
