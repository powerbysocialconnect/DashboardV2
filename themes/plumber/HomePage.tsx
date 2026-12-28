"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  Star,
} from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { homePartOrder, type HomePartId } from "./homeOrder";
import { Mark } from "./parts";
import LatestPostsBand from "./LatestPostsBand";
import { BathIcon, BoilerIcon, BurstPipeIcon, TapRepairIcon } from "./icons";
import { usePlumber } from "./usePlumber";

function HeroSection() {
  const { content, link } = usePlumber();
  const hero = content.hero ?? {};
  if (hero.enabled === false) return null;

  const callBtn = buttonColourProps(hero, "callLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const callDigits = String(hero.callPhone ?? "").replace(/[^+\d]/g, "");
  const callHref = callDigits ? `tel:${callDigits}` : "";
  const callLabel = String(hero.callLabel || (hero.callPhone ? `Call ${String(hero.callPhone)}` : "")).trim();
  // No number to call yet: the same button asks for a quote, as long as the website has a Contact page.
  const quoteHref = callHref ? "" : link("/contact");
  const quoteLabel = String(hero.quoteLabel ?? "").trim();

  const focalDesktop = String(hero.photoFocalDesktop || "100% 50%");
  const focalMobile = String(hero.photoFocalMobile || "90% 50%");

  return (
    <Mark id="hero">
      <section className="bp-hero-wrap">
        <div className="bp-hero-card">
          <div className="bp-hero-copy">
            {hero.eyebrow ? <p className="bp-mono bp-hero-eyebrow">{String(hero.eyebrow)}</p> : null}
            <h1 className="bp-display bp-hero-title">{String(hero.heading ?? "")}</h1>
            {hero.intro ? <p className="bp-hero-intro">{String(hero.intro)}</p> : null}
            {callLabel && callHref ? (
              <div className="bp-hero-actions">
                <a
                  className={`bp-pill bp-pill--dark ${callBtn.className}`.trim()}
                  style={callBtn.style}
                  href={callHref}
                >
                  <span>{callLabel}</span>
                  <Phone size={18} aria-hidden />
                </a>
              </div>
            ) : quoteLabel && quoteHref ? (
              <div className="bp-hero-actions">
                <Link
                  className={`bp-pill bp-pill--dark ${callBtn.className}`.trim()}
                  style={callBtn.style}
                  href={quoteHref}
                >
                  <span>{quoteLabel}</span>
                </Link>
              </div>
            ) : null}
          </div>
          <div className="bp-hero-media">
            {hero.photo ? (
              <img
                src={String(hero.photo)}
                alt={String(hero.photoAlt || hero.heading || "")}
                className="bp-hero-photo"
                style={
                  {
                    "--bp-focal-desktop": focalDesktop,
                    "--bp-focal-mobile": focalMobile,
                  } as React.CSSProperties
                }
              />
            ) : null}
          </div>
        </div>
      </section>
    </Mark>
  );
}

const TRUST_ICONS: Record<string, React.ComponentType<{ size?: number; fill?: string; className?: string; "aria-hidden"?: boolean }>> = {
  "shield-check": ShieldCheck,
  star: Star,
  "clock-3": Clock3,
  check: Check,
  phone: Phone,
  "map-pin": MapPin,
};

export function TrustSection() {
  const { content } = usePlumber();
  const s = content.trust ?? {};
  if (s.enabled === false) return null;

  const items = (Array.isArray(s.items) ? s.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && (item.title || item.subtitle)
  );
  if (items.length === 0) return null;

  return (
    <Mark id="trust">
      <section className="bp-trust" aria-label={String(s.ariaLabel || "Key assurances")}>
        <div className="bp-wrap">
          <ul className="bp-trust-grid">
            {items.map((item: Record<string, unknown>, idx: number) => {
              const Icon = TRUST_ICONS[String(item.icon || "check")] ?? Check;
              return (
                <li key={idx} className="bp-trust-item">
                  <span className="bp-trust-icon" aria-hidden="true">
                    <Icon size={20} fill={item.icon === "star" ? "currentColor" : "none"} />
                  </span>
                  <div className="bp-trust-copy">
                    {item.title ? <p className="bp-trust-title">{String(item.title)}</p> : null}
                    {item.subtitle ? <p className="bp-trust-sub">{String(item.subtitle)}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </Mark>
  );
}

export const SERVICE_ICONS: Record<
  string,
  React.ComponentType<{ size?: number | string; className?: string; style?: React.CSSProperties; "aria-hidden"?: boolean }>
> = {
  // Plumbing set (UIX Icons). Old Lucide names stay as aliases so saved content keeps working.
  tap: TapRepairIcon,
  boiler: BoilerIcon,
  bath: BathIcon,
  "burst-pipe": BurstPipeIcon,
  wrench: TapRepairIcon,
  flame: BoilerIcon,
  "shower-head": BathIcon,
  droplets: BurstPipeIcon,
};

function ServicesSection() {
  const { content, link } = usePlumber();
  const s = content.services ?? {};
  if (s.enabled === false) return null;

  const items = (Array.isArray(s.items) ? s.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.title
  );
  const focalDesktop = String(s.photoFocalDesktop || "50% 50%");
  const focalMobile = String(s.photoFocalMobile || "50% 50%");

  return (
    <Mark id="services">
      <section className="bp-section">
        <div className="bp-wrap bp-services-grid">
          <div className="bp-services-media">
            {s.photo ? (
              <img
                src={String(s.photo)}
                alt={String(s.photoAlt || s.title || "")}
                className="bp-services-photo"
                style={
                  {
                    "--bp-focal-desktop": focalDesktop,
                    "--bp-focal-mobile": focalMobile,
                  } as React.CSSProperties
                }
              />
            ) : null}
          </div>

          <div className="bp-services-copy">
            {s.title ? (
              <h2 className="bp-display bp-h2 bp-h2--accent-chevron">
                <ChevronRight size={34} strokeWidth={3} className="bp-accent-chevron" aria-hidden />
                <span>{String(s.title)}</span>
              </h2>
            ) : null}
            {s.intro ? <p className="bp-section-intro">{String(s.intro)}</p> : null}

            {items.length > 0 ? (
              <div className="bp-service-badges">
                {items.map((item: Record<string, unknown>, idx: number) => {
                  const Icon = SERVICE_ICONS[String(item.icon || "tap")] ?? TapRepairIcon;
                  const href = link(String(item.linkUrl || "/services"));
                  const inner = (
                    <>
                      <span className="bp-service-circle" aria-hidden="true">
                        <Icon size="52%" />
                      </span>
                      <span className="bp-service-label">{String(item.title)}</span>
                    </>
                  );
                  return href ? (
                    <Link key={idx} href={href} className="bp-service-badge">
                      {inner}
                    </Link>
                  ) : (
                    <div key={idx} className="bp-service-badge bp-service-badge--static">
                      {inner}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function WhyUsSection() {
  const { content, link } = usePlumber();
  const s = content.why_us ?? {};
  if (s.enabled === false) return null;

  const btn = buttonColourProps(s, "buttonLabel", "main", {
    bg: "var(--pc-accent)",
    fg: "var(--pc-accent-text)",
  });
  const primaryHref = link(String(s.buttonUrl || "/contact"));
  const secondaryHref = link(String(s.secondaryUrl || "/work"));
  const focalDesktop = String(s.photoFocalDesktop || "50% 50%");
  const focalMobile = String(s.photoFocalMobile || "50% 50%");

  return (
    <Mark id="why_us">
      <section className="bp-section bp-section--rule">
        <div className="bp-wrap bp-why-grid">
          <div className="bp-why-copy">
            {s.title ? <h2 className="bp-display bp-h2">{String(s.title)}</h2> : null}
            {s.intro ? <p className="bp-section-intro">{String(s.intro)}</p> : null}

            {(s.buttonLabel && primaryHref) || (s.secondaryLabel && secondaryHref) ? (
              <div className="bp-why-actions">
                {s.buttonLabel && primaryHref ? (
                  <Link
                    href={primaryHref}
                    className={`bp-pill bp-pill--accent ${btn.className}`.trim()}
                    style={btn.style}
                  >
                    <span>{String(s.buttonLabel)}</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                ) : null}
                {s.secondaryLabel && secondaryHref ? (
                  <Link href={secondaryHref} className="bp-link-underline">
                    {String(s.secondaryLabel)}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="bp-why-media">
            {s.photo ? (
              <img
                src={String(s.photo)}
                alt={String(s.photoAlt || s.title || "")}
                className="bp-why-photo"
                style={
                  {
                    "--bp-focal-desktop": focalDesktop,
                    "--bp-focal-mobile": focalMobile,
                  } as React.CSSProperties
                }
              />
            ) : null}
            {secondaryHref ? (
              <Link
                href={secondaryHref}
                className="bp-why-badge"
                aria-label={String(s.secondaryLabel || "See our work")}
              >
                <ChevronRight size={20} strokeWidth={2.5} aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function ProjectsSection() {
  const { content, link } = usePlumber();
  const s = content.projects ?? {};
  if (s.enabled === false) return null;

  const items = (Array.isArray(s.items) ? s.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && (item.title || item.photo)
  );
  if (items.length === 0) return null;

  return (
    <Mark id="projects">
      <section className="bp-section">
        <div className="bp-wrap">
          {s.title ? <h2 className="bp-display bp-h2">{String(s.title)}</h2> : null}
          <div className="bp-projects-grid">
            {items.map((item: Record<string, unknown>, idx: number) => {
              const href = link(item.linkUrl);
              const focalDesktop = String(item.photoFocalDesktop || "50% 50%");
              const focalMobile = String(item.photoFocalMobile || "50% 50%");
              const inner = (
                <>
                  <div className="bp-project-media">
                    {item.photo ? (
                      <img
                        src={String(item.photo)}
                        alt={String(item.photoAlt || item.title || "")}
                        className="bp-project-photo"
                        style={
                          {
                            "--bp-focal-desktop": focalDesktop,
                            "--bp-focal-mobile": focalMobile,
                          } as React.CSSProperties
                        }
                      />
                    ) : null}
                  </div>
                  <div className="bp-project-foot">
                    {item.title ? (
                      <h3 className="bp-display bp-project-title">{String(item.title)}</h3>
                    ) : null}
                    {href ? <ArrowRight size={16} className="bp-project-arrow" aria-hidden /> : null}
                  </div>
                </>
              );
              return href ? (
                <Link key={idx} href={href} className="bp-project-card">
                  {inner}
                </Link>
              ) : (
                <div key={idx} className="bp-project-card bp-project-card--static">
                  {inner}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </Mark>
  );
}

export function ProcessSection() {
  const { content } = usePlumber();
  const s = content.process ?? {};
  if (s.enabled === false) return null;

  const steps = (Array.isArray(s.steps) ? s.steps : []).filter(
    (step: Record<string, unknown>) => step && !step.hidden && (step.title || step.description)
  );
  if (steps.length === 0) return null;

  return (
    <Mark id="process">
      <section className="bp-section bp-section--rule">
        <div className="bp-wrap">
          {s.title ? <h2 className="bp-display bp-h2">{String(s.title)}</h2> : null}
          <ol className="bp-steps-grid">
            {steps.map((step: Record<string, unknown>, idx: number) => (
              <li key={idx} className="bp-step-item">
                <span className="bp-step-num" aria-hidden="true">
                  {String(step.number || idx + 1)}
                </span>
                <div className="bp-step-body">
                  {step.title ? <h3 className="bp-display bp-step-title">{String(step.title)}</h3> : null}
                  {step.description ? <p className="bp-step-desc">{String(step.description)}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </Mark>
  );
}

export function FaqSection({
  override,
  markId = "faq",
}: { override?: Record<string, unknown>; markId?: string } = {}) {
  const { content } = usePlumber();
  const s = override ?? content.faq ?? {};
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  if (s.enabled === false) return null;

  const items = (Array.isArray(s.items) ? s.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.question
  );
  if (items.length === 0) return null;

  return (
    <Mark id={markId}>
      <section className={`bp-section${override ? " bp-sd-faq-section" : ""}`}>
        <div className="bp-wrap">
          {s.title ? <h2 className="bp-display bp-h2">{String(s.title)}</h2> : null}
          <div className="bp-faq-list">
            {items.map((item: Record<string, unknown>, idx: number) => {
              const isOpen = openIdx === idx;
              return (
                <div key={idx} className="bp-faq-item">
                  <button
                    type="button"
                    className="bp-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                  >
                    <span>{String(item.question)}</span>
                    <span className="bp-faq-icon" aria-hidden="true">
                      {isOpen ? <Minus size={18} /> : <Plus size={18} />}
                    </span>
                  </button>
                  {isOpen && item.answer ? (
                    <div className="bp-faq-answer">
                      <p>{String(item.answer)}</p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </Mark>
  );
}

export function ReviewsQuoteSection() {
  const { content, store, isPreview } = usePlumber();
  const { subdomain } = useStorefront();
  const s = content.reviews_quote ?? {};
  const [values, setValues] = useState({ name: "", phone: "", email: "", postcode: "", jobType: "", pc_hp: "" });
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  if (s.enabled === false) return null;

  const reviews = (Array.isArray(s.items) ? s.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.quote
  );
  const hasReviewsColumn = Boolean(s.ratingSummary || reviews.length > 0);
  const jobOptions = (Array.isArray(content.services?.items) ? content.services.items : [])
    .filter((item: Record<string, unknown>) => item && !item.hidden && item.title)
    .map((item: Record<string, unknown>) => String(item.title));

  const submitBtn = buttonColourProps(s, "submitLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });

  const setField = (key: keyof typeof values) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => setValues((prev) => ({ ...prev, [key]: e.target.value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "sending") return;
    if (isPreview) {
      setError(String(s.previewBlockedText || "This is a preview, so nothing is sent."));
      return;
    }
    if (!values.name.trim() || !values.phone.trim() || !values.email.trim() || !values.postcode.trim()) {
      setError(
        String(s.validationError || "Please enter your name, phone number, email address, and postcode.")
      );
      return;
    }
    setStatus("sending");
    setError("");
    try {
      const message = [
        `Quick quote request`,
        `Phone: ${values.phone.trim()}`,
        `Postcode: ${values.postcode.trim()}`,
        values.jobType ? `Job type: ${values.jobType}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const response = await fetch("/api/storefront/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store?.id,
          subdomain,
          name: values.name.trim(),
          email: values.email.trim(),
          message,
          pc_hp: values.pc_hp,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          body.error || String(s.submitError || "Your request could not be sent. Please try again.")
        );
      }
      setStatus("sent");
    } catch (err) {
      setStatus("idle");
      setError(
        err instanceof Error
          ? err.message
          : String(s.submitError || "Your request could not be sent. Please try again.")
      );
    }
  }

  return (
    <Mark id="reviews_quote">
      <section className="bp-rq-band">
        <div className={`bp-wrap bp-rq-grid ${hasReviewsColumn ? "" : "bp-rq-grid--single"}`.trim()}>
          {hasReviewsColumn ? (
            <div className="bp-rq-reviews">
              {s.eyebrow ? <p className="bp-mono bp-rq-eyebrow">{String(s.eyebrow)}</p> : null}
              {s.title ? <h2 className="bp-display bp-h2 bp-rq-heading">{String(s.title)}</h2> : null}
              {s.ratingSummary ? (
                <div className="bp-rq-rating">
                  <span className="bp-rq-stars" aria-hidden="true">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} size={18} fill="currentColor" strokeWidth={1.5} />
                    ))}
                  </span>
                  <span className="bp-rq-rating-text">{String(s.ratingSummary)}</span>
                </div>
              ) : null}

              {reviews.length > 0 ? (
                <div className="bp-rq-cards">
                  {reviews.map((item: Record<string, unknown>, idx: number) => {
                    const meta = [item.author, item.location]
                      .map((v) => String(v ?? "").trim())
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <article key={idx} className="bp-review-card">
                        <p className="bp-review-quote">“{String(item.quote)}”</p>
                        {meta ? <p className="bp-mono bp-review-meta">{meta}</p> : null}
                      </article>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="bp-quote-card">
            {s.formTitle ? <h3 className="bp-display bp-quote-title">{String(s.formTitle)}</h3> : null}
            {s.formIntro ? <p className="bp-quote-intro">{String(s.formIntro)}</p> : null}

            {status === "sent" ? (
              <div className="bp-quote-sent" role="status">
                <p className="bp-quote-sent-title">{String(s.sentHeading || "Quote request sent")}</p>
                <p className="bp-quote-sent-body">
                  {String(s.sentBody || "Thanks — we have received your details and will be in touch soon.")}
                </p>
              </div>
            ) : (
              <form className="bp-quote-form" onSubmit={handleSubmit} noValidate>
                <input
                  type="text"
                  name="pc_hp"
                  value={values.pc_hp}
                  onChange={setField("pc_hp")}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="bp-hp"
                />
                <div className="bp-quote-fields">
                  <label className="bp-field">
                    <span className="bp-field-label">{String(s.nameLabel || "Name")}</span>
                    <input
                      type="text"
                      className="bp-input"
                      placeholder={String(s.namePlaceholder || "Full name")}
                      value={values.name}
                      onChange={setField("name")}
                      required
                    />
                  </label>
                  <label className="bp-field">
                    <span className="bp-field-label">{String(s.phoneLabel || "Phone")}</span>
                    <input
                      type="tel"
                      className="bp-input"
                      placeholder={String(s.phonePlaceholder || "Phone number")}
                      value={values.phone}
                      onChange={setField("phone")}
                      required
                    />
                  </label>
                  <label className="bp-field">
                    <span className="bp-field-label">{String(s.emailLabel || "Email")}</span>
                    <input
                      type="email"
                      className="bp-input"
                      placeholder={String(s.emailPlaceholder || "Email address")}
                      value={values.email}
                      onChange={setField("email")}
                      required
                    />
                  </label>
                  <label className="bp-field">
                    <span className="bp-field-label">{String(s.postcodeLabel || "Postcode")}</span>
                    <input
                      type="text"
                      className="bp-input"
                      placeholder={String(s.postcodePlaceholder || "Job postcode")}
                      value={values.postcode}
                      onChange={setField("postcode")}
                      required
                    />
                  </label>
                  <label className="bp-field bp-field--full">
                    <span className="bp-field-label">{String(s.jobTypeLabel || "Job type")}</span>
                    <span className="bp-select-wrap">
                      <select
                        className="bp-input bp-select"
                        value={values.jobType}
                        onChange={setField("jobType")}
                      >
                        <option value="">{String(s.jobTypePlaceholder || "Choose a service")}</option>
                        {jobOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={16} aria-hidden />
                    </span>
                  </label>
                </div>

                {error ? (
                  <p className="bp-quote-error" role="alert">
                    {error}
                  </p>
                ) : null}

                <div className="bp-quote-actions">
                  <button
                    type="submit"
                    disabled={status === "sending"}
                    className={`bp-pill bp-pill--dark ${submitBtn.className}`.trim()}
                    style={submitBtn.style}
                  >
                    <span>
                      {status === "sending"
                        ? String(s.sendingLabel || "Sending...")
                        : String(s.submitLabel || "Request my quote")}
                    </span>
                    <ArrowRight size={17} aria-hidden />
                  </button>
                </div>

                {s.urgentNote ? <p className="bp-quote-urgent">{String(s.urgentNote)}</p> : null}
              </form>
            )}
          </div>
        </div>
      </section>
    </Mark>
  );
}

const SECTIONS: Partial<Record<HomePartId, React.ComponentType>> = {
  hero: HeroSection,
  trust: TrustSection,
  services: ServicesSection,
  why_us: WhyUsSection,
  projects: ProjectsSection,
  process: ProcessSection,
  faq: FaqSection,
  latest_posts: LatestPostsBand,
  reviews_quote: ReviewsQuoteSection,
};

export default function PlumberHomePage({ order }: { order?: unknown[] }) {
  const parts = homePartOrder(order);
  return (
    <>
      {parts.map((id) => {
        const Comp = SECTIONS[id];
        return Comp ? <Comp key={id} /> : null;
      })}
    </>
  );
}
