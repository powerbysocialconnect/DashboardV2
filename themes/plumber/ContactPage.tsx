"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown, Clock3, Mail, MapPin, Phone, Star } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

export default function PlumberContactPage({ initialSent = false }: { initialSent?: boolean }) {
  const { content, store, isPreview, hasPage, link } = usePlumber();
  const { subdomain } = useStorefront();

  const cp = content.contact_page ?? {};
  const rq = content.reviews_quote ?? {};
  const svcs = content.services ?? {};

  const [values, setValues] = useState({
    name: "",
    phone: "",
    email: "",
    postcode: "",
    jobType: "",
    pc_hp: "",
  });
  const [status, setStatus] = useState<"idle" | "sending" | "sent">(initialSent ? "sent" : "idle");
  const [error, setError] = useState("");

  const callPhone = String(cp.callPhone ?? "").trim();
  const callDigits = callPhone.replace(/[^+\d]/g, "");
  const callHref = callDigits ? `tel:${callDigits}` : "";
  const callLabel = String(cp.callLabel || (callPhone ? `Call ${callPhone}` : "")).trim();
  const callBtn = buttonColourProps(cp, "callLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const submitBtn = buttonColourProps(rq, "submitLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });

  const serviceOptions = (Array.isArray(svcs.items) ? svcs.items : [])
    .filter((item: Record<string, unknown>) => item && !item.hidden && item.title)
    .map((item: Record<string, unknown>) => String(item.title));

  const setField = (key: keyof typeof values) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => setValues((prev) => ({ ...prev, [key]: e.target.value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "sending") return;
    if (isPreview) {
      setError(String(rq.previewBlockedText || "This is a preview, so nothing is sent."));
      return;
    }
    if (!values.name.trim() || !values.phone.trim() || !values.email.trim() || !values.postcode.trim()) {
      setError(
        String(rq.validationError || "Please enter your name, phone number, email address, and postcode.")
      );
      return;
    }
    setStatus("sending");
    setError("");
    try {
      const message = [
        `Quote request`,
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
          body.error || String(rq.submitError || "Your request could not be sent. Please try again.")
        );
      }
      setStatus("sent");
    } catch (err) {
      setStatus("idle");
      setError(
        err instanceof Error
          ? err.message
          : String(rq.submitError || "Your request could not be sent. Please try again.")
      );
    }
  }

  if (status === "sent") {
    const senderName = values.name.trim() || String(cp.successFallbackName || "Name");
    const nextSteps = (Array.isArray(cp.successSteps) ? cp.successSteps : []).filter(
      (step: Record<string, unknown>) => step && !step.hidden && step.text
    );
    const homeHref = link("/");
    const blogHref = hasPage("blog") ? link("/blog") : "";
    const urgentLine = String(cp.successUrgentNote ?? "").trim();

    return (
      <Mark id="contact_page">
        <section className="bp-section bp-qs-section">
          <div className="bp-wrap bp-qs-wrap">
            <span className="bp-qs-check" aria-hidden="true">
              <Check size={24} strokeWidth={2.5} />
            </span>
            <h1 className="bp-display bp-qs-title">
              {String(cp.successHeadingPrefix || "Thanks,")} {senderName}
            </h1>
            {cp.successSubtitle ? <p className="bp-qs-sub">{String(cp.successSubtitle)}</p> : null}

            {nextSteps.length > 0 ? (
              <div className="bp-qs-next">
                {cp.successStepsHeading ? (
                  <h2 className="bp-display bp-qs-next-title">{String(cp.successStepsHeading)}</h2>
                ) : null}
                <ol className="bp-qs-steps">
                  {nextSteps.map((step: Record<string, unknown>, idx: number) => (
                    <li key={idx} className="bp-qs-step">
                      <span className="bp-qs-step-num">{String(step.number || idx + 1)}</span>
                      <span>{String(step.text)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}

            {urgentLine ? <p className="bp-qs-urgent">{urgentLine}</p> : null}

            <div className="bp-qs-actions">
              {cp.successHomeLabel && homeHref ? (
                <Link href={homeHref} className="bp-pill bp-pill--dark">
                  <span>{String(cp.successHomeLabel)}</span>
                </Link>
              ) : null}
              {cp.successBlogLabel && blogHref ? (
                <Link href={blogHref} className="bp-pill bp-pill--accent">
                  <span>{String(cp.successBlogLabel)}</span>
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      </Mark>
    );
  }

  const infoItems = [
    { icon: Phone, label: cp.phoneLabel, value: cp.phoneValue, href: cp.phoneValue ? `tel:${String(cp.phoneValue).replace(/[^+\d]/g, "")}` : "" },
    { icon: Mail, label: cp.emailLabel, value: cp.emailValue, href: cp.emailValue ? `mailto:${String(cp.emailValue).trim()}` : "" },
    { icon: Clock3, label: cp.hoursLabel, value: cp.hoursValue, href: "" },
    { icon: MapPin, label: cp.areaLabel, value: cp.areaValue, href: "" },
  ].filter((row) => String(row.value ?? "").trim());

  const reviews = (Array.isArray(rq.items) ? rq.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.quote
  );
  const ratingSummary = String(rq.ratingSummary ?? "").trim();
  const hasReviews = Boolean(ratingSummary) || reviews.length > 0;

  return (
    <>
      <Mark id="contact_page">
        <section className="bp-hero-wrap bp-sp-hero">
          <div className="bp-wrap bp-sp-hero-grid">
            <div className="bp-sp-hero-copy">
              {cp.eyebrow ? <p className="bp-mono bp-sp-eyebrow">{String(cp.eyebrow)}</p> : null}
              {cp.heading ? <h1 className="bp-display bp-sp-title">{String(cp.heading)}</h1> : null}
              {cp.intro ? <p className="bp-sp-intro">{String(cp.intro)}</p> : null}
              {callLabel && callHref ? (
                <div className="bp-sp-hero-actions">
                  <a
                    href={callHref}
                    className={`bp-pill bp-pill--dark ${callBtn.className}`.trim()}
                    style={callBtn.style}
                  >
                    <span>{callLabel}</span>
                    <Phone size={16} aria-hidden />
                  </a>
                </div>
              ) : null}
            </div>

            <div className="bp-sp-hero-visual is-badge">
              <span className="bp-sp-hero-circle" aria-hidden="true">
                <Phone size={44} />
              </span>
            </div>
          </div>
        </section>

        <section className="bp-section bp-ct-main-section">
          <div className="bp-wrap bp-ct-grid">
            <div className="bp-ct-form-card">
              {rq.formTitle ? <h2 className="bp-display bp-ct-card-title">{String(rq.formTitle)}</h2> : null}
              <form className="bp-quote-form" onSubmit={handleSubmit} noValidate>
                <input
                  type="text"
                  name="pc_hp"
                  value={values.pc_hp}
                  onChange={setField("pc_hp")}
                  tabIndex={-1}
                  autoComplete="off"
                  className="bp-sr-only"
                  aria-hidden="true"
                />
                <div className="bp-quote-fields">
                  <label className="bp-field">
                    <span className="bp-field-label">{String(rq.nameLabel || "Name")}</span>
                    <input
                      className="bp-input"
                      type="text"
                      value={values.name}
                      onChange={setField("name")}
                      placeholder={String(rq.namePlaceholder || "Full name")}
                      required
                    />
                  </label>
                  <label className="bp-field">
                    <span className="bp-field-label">{String(rq.phoneLabel || "Phone")}</span>
                    <input
                      className="bp-input"
                      type="tel"
                      value={values.phone}
                      onChange={setField("phone")}
                      placeholder={String(rq.phonePlaceholder || "Phone number")}
                      required
                    />
                  </label>
                  <label className="bp-field">
                    <span className="bp-field-label">{String(rq.emailLabel || "Email")}</span>
                    <input
                      className="bp-input"
                      type="email"
                      value={values.email}
                      onChange={setField("email")}
                      placeholder={String(rq.emailPlaceholder || "Email address")}
                      required
                    />
                  </label>
                  <label className="bp-field">
                    <span className="bp-field-label">{String(rq.postcodeLabel || "Postcode")}</span>
                    <input
                      className="bp-input"
                      type="text"
                      value={values.postcode}
                      onChange={setField("postcode")}
                      placeholder={String(rq.postcodePlaceholder || "Job postcode")}
                      required
                    />
                  </label>
                  <label className="bp-field bp-field--full">
                    <span className="bp-field-label">{String(rq.jobTypeLabel || "Job type")}</span>
                    <span className="bp-select-wrap">
                      <select className="bp-input bp-select" value={values.jobType} onChange={setField("jobType")}>
                        <option value="">{String(rq.jobTypePlaceholder || "Choose a service")}</option>
                        {serviceOptions.map((opt: string) => (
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

                <div className="bp-ct-submit-row">
                  <button
                    type="submit"
                    className={`bp-pill bp-pill--dark ${submitBtn.className}`.trim()}
                    style={submitBtn.style}
                    disabled={status === "sending"}
                  >
                    <span>
                      {status === "sending"
                        ? String(rq.sendingLabel || "Sending...")
                        : String(rq.submitLabel || "Request my quote")}
                    </span>
                    <ArrowRight size={17} aria-hidden />
                  </button>
                </div>
              </form>
            </div>

            {infoItems.length > 0 ? (
              <aside className="bp-ct-info-card">
                {cp.infoHeading ? <h2 className="bp-display bp-ct-card-title">{String(cp.infoHeading)}</h2> : null}
                <ul className="bp-ct-info-list">
                  {infoItems.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <li key={idx} className="bp-ct-info-item">
                        <span className="bp-sd-icon-circle" aria-hidden="true">
                          <Icon size={15} />
                        </span>
                        <div>
                          {item.label ? <p className="bp-ct-info-label">{String(item.label)}</p> : null}
                          {item.href ? (
                            <a href={item.href} className="bp-ct-info-value">
                              {String(item.value)}
                            </a>
                          ) : (
                            <p className="bp-ct-info-value">{String(item.value)}</p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </aside>
            ) : null}
          </div>
        </section>
      </Mark>

      {rq.enabled !== false && hasReviews ? (
        <Mark id="reviews_quote">
          <section className="bp-ct-reviews-band">
            <div className="bp-wrap">
              {rq.title ? <h2 className="bp-display bp-ct-reviews-title">{String(rq.title)}</h2> : null}
              {ratingSummary ? (
                <div className="bp-rq-rating bp-ct-rating-row">
                  <span className="bp-rq-stars" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((s) => (
                      <Star key={s} size={18} fill="currentColor" strokeWidth={1.5} />
                    ))}
                  </span>
                  <span className="bp-rq-rating-text">{ratingSummary}</span>
                </div>
              ) : null}

              {reviews.length > 0 ? (
                <div className="bp-ct-reviews-grid">
                  {reviews.map((rev: Record<string, unknown>, idx: number) => {
                    const author = String(rev.author ?? "").trim();
                    const location = String(rev.location ?? "").trim();
                    const meta = [author, location].filter(Boolean).join(" · ");
                    return (
                      <article key={idx} className="bp-review-card">
                        <p className="bp-review-quote">&ldquo;{String(rev.quote)}&rdquo;</p>
                        {meta ? <p className="bp-mono bp-review-author">{meta}</p> : null}
                      </article>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </section>
        </Mark>
      ) : null}
    </>
  );
}
