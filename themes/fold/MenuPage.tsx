"use client";

import React, { useEffect, useState } from "react";
import { BannerSection, DishRow, getMenuCategories, HeadingWithAccent, Mark } from "./parts";
import { useFold } from "./useFold";

export default function MenuPage() {
  const { content, isPreview } = useFold();
  const hero = content.menu_hero;
  const allergens = content.menu_allergens;
  const categories = getMenuCategories(content);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (categories.length === 0) return;
    const onScroll = () => {
      const bar = document.querySelector<HTMLElement>("[data-fold-cat-bar]");
      const offset = (bar ? bar.offsetHeight : 0) + 40;
      let current = 0;
      categories.forEach((cat, idx) => {
        const el = document.getElementById(cat.id);
        if (el && el.getBoundingClientRect().top <= offset) current = idx;
      });
      setActiveIdx(current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [categories]);

  return (
    <>
      {hero?.enabled !== false ? (
        <Mark id="menu_hero">
          <section className="page-hero">
            <div className="wrap">
              {hero.eyebrow ? <p className="eyebrow">{hero.eyebrow}</p> : null}
              <HeadingWithAccent title={hero.title} accent={hero.titleAccent} />
              {hero.lede ? <p className="lede">{hero.lede}</p> : null}
              {hero.hoursLine ? <p className="hours-line">{hero.hoursLine}</p> : null}
            </div>
          </section>
        </Mark>
      ) : null}

      {categories.length > 0 ? (
        <div className="cat-bar" data-fold-cat-bar>
          <div className="wrap">
            <ul>
              {categories.map((cat, idx) => (
                <li key={cat.id}>
                  <a
                    href={`#${cat.id}`}
                    className={idx === activeIdx ? "is-on" : undefined}
                    aria-current={idx === activeIdx ? "true" : undefined}
                  >
                    <span className="num">{String(idx + 1).padStart(2, "0")}</span>
                    {cat.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {content.menu_preview?.enabled !== false
        ? categories.map((cat, idx) => {
            const tone = idx % 2 === 0 ? "sec--story" : "sec--oat";
            return (
              <Mark key={cat.id} id="menu_preview">
                <section className={`cat-sec ${tone}`} id={cat.id}>
                  <div className="wrap">
                    <p className="eyebrow">{String(idx + 1).padStart(2, "0")}{isPreview ? " · Sample menu" : ""}</p>
                    <h2>
                      <em>{cat.label}.</em>
                    </h2>
                    <div className="cat-grid">
                      <div className="cat-feature">
                        {cat.featuredImage ? (
                          <img src={cat.featuredImage} alt={cat.featuredImageAlt} loading="lazy" />
                        ) : null}
                        <div className="feature-cap">
                          <div>
                            <div className="tag">Featured</div>
                            <div className="name">{cat.featuredName}</div>
                          </div>
                          {cat.featuredPrice ? (
                            <div className="price">£{cat.featuredPrice.replace(/^£/, "")}</div>
                          ) : null}
                        </div>
                      </div>
                      <ul className="cat-items">
                        {cat.items.map((item: any, itemIdx: number) => (
                          <DishRow
                            key={itemIdx}
                            name={item.name}
                            description={item.description}
                            price={item.price}
                            tags={item.tags}
                          />
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>
              </Mark>
            );
          })
        : null}

      {allergens?.enabled !== false ? (
        <Mark id="menu_allergens">
          <section className="allergen">
            <div className="wrap">
              <div>
                <h2>{allergens.title}</h2>
              </div>
              {allergens.text ? <p>{allergens.text}</p> : null}
            </div>
          </section>
        </Mark>
      ) : null}

      <BannerSection id="menu_banner" />
    </>
  );
}
