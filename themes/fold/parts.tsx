"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Coffee,
  Heart,
  Receipt,
  ShoppingBag,
  Sparkles,
  Star,
  Utensils,
} from "lucide-react";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { buttonColourProps, type ButtonColourLook } from "@/lib/themes/buttonColours";
import theme from "./definition";
import { validSocialUrl } from "./socials";
import { useFold } from "./useFold";
import { slugifyCategory } from "./menuData";

const LABELS: Record<string, string> = Object.fromEntries(theme.editableSections.map((s) => [s.id, s.label]));

const PILLAR_ICONS: Record<string, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  coffee: Coffee,
  heart: Heart,
  utensils: Utensils,
  receipt: Receipt,
  bag: ShoppingBag,
  sparkles: Sparkles,
};

export function PillarIcon({ name }: { name?: string }) {
  if (!name || name === "none") return null;
  const Icon = PILLAR_ICONS[name] || Coffee;
  return <Icon className="ico" aria-hidden />;
}

export function Stars({ count = 5, label = "Sample rating" }: { count?: number; label?: string }) {
  const n = Math.max(0, Math.min(5, Math.round(count)));
  if (n === 0) return null;
  return (
    <span className="stars" aria-label={label}>
      {Array.from({ length: n }, (_, i) => (
        <Star key={i} className="ico" aria-hidden />
      ))}
    </span>
  );
}

const BTN_LOOKS: Record<"main" | "second", ButtonColourLook> = {
  main: { bg: "var(--pc-accent)", fg: "var(--pc-accent-text)" },
  second: { bg: "var(--pc-bg)", fg: "var(--pc-accent)" },
};

export function foldButtonColour(data: Record<string, unknown> | undefined, labelKey: string, kind: "main" | "second") {
  if (!data) return { className: "", style: undefined };
  return buttonColourProps(data, labelKey, kind, BTN_LOOKS[kind]);
}

export function FoldButton({
  href,
  label,
  variant = "primary",
  arrow = "right",
  data,
  labelKey = "buttonLabel",
  className = "",
}: {
  href?: string;
  label?: string;
  variant?: "primary" | "outline" | "light" | "ghost-light";
  arrow?: "right" | "up" | "none";
  data?: Record<string, unknown>;
  labelKey?: string;
  className?: string;
}) {
  if (!href || !label) return null;
  const kind: "main" | "second" = variant === "light" ? "second" : "main";
  const bc = variant === "primary" || variant === "light" ? foldButtonColour(data, labelKey, kind) : { className: "", style: undefined };
  const Icon = arrow === "up" ? ArrowUpRight : arrow === "right" ? ArrowRight : null;
  const isExternal = /^(https?:|mailto:|tel:)/i.test(href);

  const inner = (
    <>
      <span>{label}</span>
      {Icon ? <Icon className="ico" aria-hidden /> : null}
    </>
  );

  const cls = `btn btn--${variant} ${bc.className} ${className}`.trim();

  if (isExternal) {
    return (
      <a className={cls} href={href} style={bc.style} target="_blank" rel="noopener noreferrer">
        {inner}
      </a>
    );
  }
  return (
    <Link className={cls} href={href} style={bc.style}>
      {inner}
    </Link>
  );
}

/** Click-to-edit + per-section colour scope (`sectionStyle`). */
export function Mark({ id, children }: { id: string; children: React.ReactNode }) {
  const { content, isPreview } = useFold();
  return (
    <EditorSectionMarker
      sectionId={id}
      label={LABELS[id]}
      isPreview={isPreview}
      section={(content as Record<string, any>)[id]}
    >
      {children}
    </EditorSectionMarker>
  );
}

const TAG_TITLES: Record<string, string> = {
  V: "Vegetarian",
  VG: "Vegan",
  GF: "Gluten free",
};

export function DietaryTags({ tags }: { tags?: string }) {
  const list = String(tags ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (list.length === 0) return null;
  return (
    <div className="dish-tags">
      {list.map((tag, i) => (
        <span key={`${tag}-${i}`} className="tg" title={TAG_TITLES[tag] ?? tag}>
          {tag}
        </span>
      ))}
    </div>
  );
}

export function DishRow({
  name,
  description,
  price,
  tags,
}: {
  name: string;
  description?: string;
  price?: string;
  tags?: string;
}) {
  return (
    <li>
      <div>
        <div className="n">{name}</div>
        {description ? <div className="d">{description}</div> : null}
      </div>
      <div className="p">
        {price ? <span className="price">£{String(price).replace(/^£/, "")}</span> : null}
        <DietaryTags tags={tags} />
      </div>
    </li>
  );
}

export function HeadingWithAccent({
  title,
  accent,
  end,
  className,
}: {
  title?: string;
  accent?: string;
  end?: string;
  className?: string;
}) {
  const t = String(title ?? "").trim();
  const a = String(accent ?? "").trim();
  const e = String(end ?? "").trim();
  // If `title` already ends with `accent` (e.g. "A little corner of Bristol" + "Bristol"), avoid repeating `accent`.
  const prefix = a && t.toLowerCase().endsWith(a.toLowerCase()) ? t.slice(0, t.length - a.length).trimEnd() : t;
  return (
    <h2 className={className}>
      {prefix}
      {a ? (
        <>
          {prefix ? " " : ""}
          <em>{a}</em>
        </>
      ) : null}
      {e ? (
        <>
          <br />
          {e}
        </>
      ) : null}
    </h2>
  );
}

export function ContactCard() {
  const { content, isPreview } = useFold();
  const ft = content.footer;
  const vb = content.visit_booking;
  const address = [ft.addressLine1, ft.addressLine2].map((v) => String(v ?? "").trim()).filter(Boolean).join(", ");
  const phone = String(ft.phone ?? "").trim();
  const email = String(vb.cardEmail ?? "").trim();
  const hours1 = String(ft.hoursLine1 ?? "").trim();
  const hours2 = String(ft.hoursLine2 ?? "").trim();
  const instagram = validSocialUrl(ft.instagramUrl, isPreview);
  const facebook = validSocialUrl(ft.facebookUrl, isPreview);
  const hasInfo = Boolean(address || phone || email);

  return (
    <aside className="card card--info">
      {ft.note ? <p className="eyebrow">{ft.note}</p> : null}
      {ft.brandName ? <p className="biz">{ft.brandName}</p> : null}
      {hasInfo ? (
        <ul className="info-list">
          {address ? <li>{address}</li> : null}
          {phone ? (
            <li>
              <a href={`tel:${phone.replace(/\s+/g, "")}`}>{phone}</a>
            </li>
          ) : null}
          {email ? (
            <li>
              <a href={`mailto:${email}`}>{email}</a>
            </li>
          ) : null}
        </ul>
      ) : null}
      {hours1 || hours2 ? (
        <div className="hours">
          {vb.hoursHeading ? <h4>{vb.hoursHeading}</h4> : null}
          {hours1 ? <p>{hours1}</p> : null}
          {hours2 ? <p>{hours2}</p> : null}
        </div>
      ) : null}
      {instagram || facebook ? (
        <>
          {vb.cardFollowHeading ? <h4 className="follow-h">{vb.cardFollowHeading}</h4> : null}
          <div className="socials">
            {instagram ? (
              <a className="social" href={instagram} target="_blank" rel="noopener noreferrer">
                Instagram
              </a>
            ) : null}
            {facebook ? (
              <a className="social" href={facebook} target="_blank" rel="noopener noreferrer">
                Facebook
              </a>
            ) : null}
          </div>
        </>
      ) : null}
      {phone ? (
        <div className="prefer">
          {vb.preferCallHeading ? <h4>{vb.preferCallHeading}</h4> : null}
          <a href={`tel:${phone.replace(/\s+/g, "")}`}>{phone}</a>
        </div>
      ) : null}
    </aside>
  );
}

export function FaqList({ items }: { items: Array<{ question?: string; answer?: string }> }) {
  const valid = (items ?? []).filter((i) => i?.question && i?.answer);
  if (valid.length === 0) return null;
  return (
    <div className="faq">
      {valid.map((item, idx) => (
        <details key={idx} open={idx === 0}>
          <summary>
            {item.question}
            <ChevronDown className="ico" aria-hidden />
          </summary>
          <div className="ans">{item.answer}</div>
        </details>
      ))}
    </div>
  );
}

export function BannerSection({ id }: { id: string }) {
  const { content, link } = useFold();
  const s = content[id];
  if (!s || s.enabled === false) return null;
  const primaryHref = link(s.primaryUrl ?? s.buttonUrl);
  const primaryLabel = s.primaryLabel ?? s.buttonLabel;
  const secondaryHref = link(s.secondaryUrl);
  const secondaryLabel = s.secondaryLabel;

  return (
    <Mark id={id}>
      <section className="sec sec--tight sec--porcelain">
        <div className="wrap">
          <div className="banner">
            {s.image ? <img src={s.image} alt={s.imageAlt ?? ""} loading="lazy" /> : null}
            <div className="banner-inner">
              {s.eyebrow ? <p className="eyebrow">{s.eyebrow}</p> : null}
              <HeadingWithAccent title={s.title} accent={s.titleAccent} />
              {s.text ? <p>{s.text}</p> : null}
              {primaryHref || secondaryHref ? (
                <div className="btn-row">
                  <FoldButton
                    href={primaryHref}
                    label={primaryLabel}
                    variant="light"
                    arrow="right"
                    data={s}
                    labelKey={s.primaryLabel !== undefined ? "primaryLabel" : "buttonLabel"}
                  />
                  <FoldButton href={secondaryHref} label={secondaryLabel} variant="ghost-light" arrow="none" />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </Mark>
  );
}

export function ReviewsSection() {
  const { content, isPreview } = useFold();
  const s = content.reviews;
  if (!s || s.enabled === false) return null;
  const items: Array<{ quote?: string; author?: string; rating?: number; dark?: boolean }> = Array.isArray(s.items)
    ? s.items.filter((r: any) => r?.quote)
    : [];
  const ratingNumber = String(s.ratingNumber ?? "").trim();
  if (items.length === 0 && !ratingNumber) return null;

  const gridSlots = ["rv--a", "rv--b", "rv--c", "rv--d", "rv--e"];

  return (
    <Mark id="reviews">
      <section className="sec sec--story" id="reviews">
        <div className="wrap">
          <div className="sec-head">
            <div>
              {s.eyebrow ? <p className="eyebrow">{s.eyebrow}</p> : null}
              <HeadingWithAccent title={s.title} accent={s.titleAccent} />
            </div>
            {ratingNumber ? (
              <div className="rating">
                <div className="rating-num">{ratingNumber}</div>
                <Stars count={5} label={isPreview ? "Sample rating" : `Rated ${ratingNumber} out of 5`} />
                <div className="rating-meta">
                  {s.ratingCount ? <div>{s.ratingCount}</div> : null}
                  {s.ratingNote ? <div className="small muted">{s.ratingNote}</div> : null}
                </div>
              </div>
            ) : null}
          </div>
          {items.length > 0 ? (
            <div className="rv-grid">
              {items.map((item, idx) => {
                const stars = typeof item.rating === "number" ? Math.max(0, Math.min(5, Math.round(item.rating))) : 5;
                return (
                  <article
                    key={idx}
                    className={`rv ${gridSlots[idx % gridSlots.length]} ${item.dark ? "rv--dark" : ""}`}
                  >
                    <Stars count={stars} label={isPreview ? "Sample rating" : `${stars} out of 5 stars`} />
                    <blockquote>“{item.quote}”</blockquote>
                    {item.author ? <p className="who">{item.author}</p> : null}
                  </article>
                );
              })}
            </div>
          ) : null}
        </div>
      </section>
    </Mark>
  );
}

export function getMenuCategories(content: Record<string, any>) {
  const rawCats = content.menu_preview?.categories;
  const rawItems = content.menu_preview?.items;
  if (!Array.isArray(rawCats)) return [];
  const flatItems = Array.isArray(rawItems) ? rawItems : [];
  return rawCats.map((cat: any, idx: number) => {
    const id = slugifyCategory(String(cat?.id || cat?.label || `category-${idx + 1}`));
    const matched = flatItems.filter((it: any) => slugifyCategory(String(it?.categoryId || "")) === id);
    return {
      id,
      label: String(cat?.label ?? `Category ${idx + 1}`),
      featuredImage: String(cat?.featuredImage ?? ""),
      featuredImageAlt: String(cat?.featuredImageAlt ?? cat?.featuredName ?? ""),
      featuredName: String(cat?.featuredName ?? ""),
      featuredDesc: String(cat?.featuredDesc ?? ""),
      featuredPrice: String(cat?.featuredPrice ?? ""),
      items: matched.length > 0 ? matched : Array.isArray(cat?.items) ? cat.items : [],
    };
  });
}
