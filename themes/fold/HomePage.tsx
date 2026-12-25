"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import PostCard from "@/components/blog/PostCard";
import { latestPostsSpans, latestPostsView } from "@/lib/blog/latestPosts";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { homePartOrder, type HomePartId } from "./homeOrder";
import { validSocialUrl } from "./socials";
import { isBookPath } from "@/lib/bookings/live";
import {
  BannerSection,
  DishRow,
  FoldButton,
  getMenuCategories,
  HeadingWithAccent,
  Mark,
  PillarIcon,
  ReviewsSection,
} from "./parts";
import { PAGE_PATHS, useFold } from "./useFold";

export default function HomePage({ order }: { order?: readonly unknown[] | null }) {
  const { content, posts, store, isPreview, link } = useFold();
  const { themeCode } = useStorefront();
  const { hero, story, menu_preview: mp, pillars, gallery, latest_posts: latest } = content;

  const categories = getMenuCategories(content);
  const firstCat = categories[0];
  // The featured card already shows one dish, so the list skips it (no duplicate rows).
  const featuredName = String(mp.featuredName || firstCat?.featuredName || "").trim().toLowerCase();
  const featuredItems = (firstCat?.items ?? [])
    .filter((item: any) => String(item?.name ?? "").trim().toLowerCase() !== featuredName)
    .slice(0, 5);
  const menuHref = link(mp.buttonUrl || PAGE_PATHS.menu);
  // The category tiles open a part of the Menu page, also when the button opens the booking page.
  const tilesHref = isBookPath(mp.buttonUrl) ? link(PAGE_PATHS.menu) : menuHref;

  const stats: Array<{ number?: string; label?: string }> = Array.isArray(story.stats)
    ? story.stats.filter((s: any) => s?.number || s?.label)
    : [];
  const pillarItems: Array<{ icon?: string; title?: string; text?: string }> = Array.isArray(pillars.items)
    ? pillars.items.filter((p: any) => p?.title || p?.text)
    : [];
  const galleryItems: Array<{ image?: string; alt?: string }> = Array.isArray(gallery.items)
    ? gallery.items.filter((g: any) => g?.image)
    : [];

  const latestView = latestPostsView({
    posts,
    setting: latest.limit,
    order: latest.order,
    chosen: latest.chosen,
    planName: store?.current_plan_name,
    isPreview,
    themeCode,
  });

  const wordmark = String(hero.wordmark || store?.name || (isPreview ? "Fold Café" : "")).trim();
  const followHref = validSocialUrl(gallery.followUrl, isPreview);

  const parts: Record<HomePartId, React.ReactNode> = {
    hero: (
      <Mark id="hero">
        <section className="sec hero sec--espresso">
          <div className="wrap">
            {hero.location || hero.highlights ? (
              <div className="hero-meta">
                <span>{hero.location}</span>
                <span>{hero.highlights}</span>
              </div>
            ) : null}
            <div className="hero-stage">
              {wordmark ? <h1 className="wordmark">{wordmark}</h1> : null}
              {hero.image ? (
                <img className="hero-img" src={hero.image} alt={hero.imageAlt ?? ""} loading="eager" />
              ) : null}
            </div>
          </div>
        </section>
      </Mark>
    ),

    story: (
      <Mark id="story">
        <section className="sec sec--story">
          <div className="wrap">
            {story.eyebrow ? <p className="eyebrow">{story.eyebrow}</p> : null}
            <HeadingWithAccent
              className="story-h"
              title={story.title}
              accent={story.titleAccent}
              end={story.titleEnd}
            />
            {story.text1 || story.text2 ? (
              <div className="story-grid" style={{ marginTop: 44 }}>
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
    ),

    menu_preview: (
      <Mark id="menu_preview">
        <section className="sec sec--oat">
          <div className="wrap">
            <div className="sec-head">
              <div>
                {mp.eyebrow ? <p className="eyebrow">{mp.eyebrow}</p> : null}
                <HeadingWithAccent title={mp.title} accent={mp.titleAccent} />
              </div>
              {mp.aside ? <p className="aside">{mp.aside}</p> : null}
            </div>
            <div className="menu-preview">
              <ul className="cat-list" aria-label="Menu categories">
                {categories.map((cat, idx) => (
                  <li key={cat.id}>
                    <a
                      href={tilesHref ? `${tilesHref}#${cat.id}` : `#${cat.id}`}
                      className={idx === 0 ? "is-on" : undefined}
                    >
                      <span className="num">{String(idx + 1).padStart(2, "0")}</span>
                      {cat.label}
                      <ArrowUpRight className="ico" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>

              <div className="feature">
                {mp.featuredImage || firstCat?.featuredImage ? (
                  <img
                    src={mp.featuredImage || firstCat?.featuredImage}
                    alt={mp.featuredImageAlt || firstCat?.featuredImageAlt || ""}
                    loading="lazy"
                  />
                ) : null}
                <div className="feature-cap">
                  <div>
                    {mp.featuredTag ? <div className="tag">{mp.featuredTag}</div> : null}
                    <div className="name">{mp.featuredName || firstCat?.featuredName}</div>
                    {mp.featuredDesc || firstCat?.featuredDesc ? (
                      <div className="sub">{mp.featuredDesc || firstCat?.featuredDesc}</div>
                    ) : null}
                  </div>
                  {mp.featuredPrice || firstCat?.featuredPrice ? (
                    <div className="price">£{String(mp.featuredPrice || firstCat?.featuredPrice).replace(/^£/, "")}</div>
                  ) : null}
                </div>
              </div>

              <div className="dish-col">
                <ul className="dish-list">
                  {featuredItems.map((item: any, idx: number) => (
                    <DishRow
                      key={idx}
                      name={item.name}
                      description={item.description}
                      price={item.price}
                    />
                  ))}
                </ul>
                {menuHref && mp.buttonLabel ? (
                  <div className="actions">
                    <FoldButton href={menuHref} label={mp.buttonLabel} variant="outline" arrow="right" />
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      </Mark>
    ),

    pillars: (
      <Mark id="pillars">
        <section className="sec sec--cocoa">
          <div className="wrap">
            {pillars.eyebrow ? <p className="eyebrow">{pillars.eyebrow}</p> : null}
            {pillars.lede ? <p className="lede pillars-lede">{pillars.lede}</p> : null}
            {pillarItems.length > 0 ? (
              <div className="pillars">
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
    ),

    gallery: (
      <Mark id="gallery">
        <section className="sec sec--almond">
          <div className="wrap">
            <div className="sec-head">
              <div>
                {gallery.eyebrow ? <p className="eyebrow">{gallery.eyebrow}</p> : null}
                <HeadingWithAccent title={gallery.title} accent={gallery.titleAccent} />
              </div>
              {gallery.followLabel && followHref ? (
                <FoldButton
                  href={followHref}
                  label={gallery.followLabel}
                  variant="outline"
                  arrow="up"
                />
              ) : null}
            </div>
            {galleryItems.length > 0 ? (
              <div className="gallery gallery--six">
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
    ),

    reviews: <ReviewsSection />,

    latest_posts: latestView.show ? (
      <Mark id="latest_posts">
        <section className="sec sec--oat">
          <div className="wrap">
            <div className="sec-head">
              <div>
                {latest.eyebrow ? <p className="eyebrow">{latest.eyebrow}</p> : null}
                <h2>{latest.title}</h2>
                {latest.intro ? <p className="aside" style={{ marginTop: 12 }}>{latest.intro}</p> : null}
              </div>
              <FoldButton
                href={link(PAGE_PATHS.blog)}
                label={latest.buttonLabel || "View all posts"}
                variant="outline"
                arrow="right"
              />
            </div>
            {latestView.posts.length > 0 ? (
              <div className="fold-posts-grid">
                {latestView.posts.map((post, idx) => (
                  <div
                    key={post.slug}
                    className={`fold-post-col span-${latestPostsSpans(latestView.posts.length)[idx] ?? 4}`}
                  >
                    <PostCard post={post} />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      </Mark>
    ) : null,

    banner: <BannerSection id="banner" />,
  };

  return (
    <>
      {homePartOrder(order).map((id) => {
        if (content[id]?.enabled === false) return null;
        return <React.Fragment key={id}>{parts[id]}</React.Fragment>;
      })}
    </>
  );
}
