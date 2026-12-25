"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { Mark } from "./parts";
import LatestPostsBand from "./LatestPostsBand";
import CtaBand from "./CtaBand";
import { usePainter } from "./usePainter";

export default function ContactPage() {
  const { content, link } = usePainter();
  const s = content.contact_page ?? {};
  const { store, subdomain, isPreview } = useStorefront();
  // Empty when the button opens the booking page and bookings are off: the button then hides.
  const successHref = link(String(s.successButtonUrl || "/"));

  const [values, setValues] = useState({
    name: "",
    email: "",
    postcode: "",
    need: "",
    message: "",
    pc_hp: "",
  });
  const [owned, setOwned] = useState<{ label: string; options: string[] } | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isPreview || !store?.id) return;
    let cancelled = false;
    fetch(`/api/storefront/contact?storeId=${encodeURIComponent(store.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const need = data?.need;
        if (!cancelled && need && Array.isArray(need.options) && need.options.length > 0) {
          setOwned({ label: String(need.label || ""), options: need.options.map(String) });
          setValues((now) => ({ ...now, need: "" }));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isPreview, store?.id]);

  const themeNeedLabel = String(s.needLabel ?? "").trim();
  const themeNeedOptions: string[] = (Array.isArray(s.needOptions) ? s.needOptions : [])
    .map((o: { label?: string }) => String(o?.label ?? "").trim())
    .filter(Boolean);
  const needLabel = owned ? owned.label || themeNeedLabel : themeNeedLabel;
  const needOptions = owned ? owned.options : themeNeedOptions;

  const set =
    (key: keyof typeof values) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setValues((now) => ({ ...now, [key]: e.target.value }));

  const submitBtn = buttonColourProps(s, "buttonLabel", "main", {
    bg: "var(--pc-accent)",
    fg: "var(--pc-accent-text)",
  });
  const successBtn = buttonColourProps(s, "successButtonLabel", "second", {
    bg: "var(--ao-dark)",
    fg: "var(--ao-paper)",
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    if (isPreview) {
      setError("This is a preview, so nothing is sent.");
      return;
    }
    setState("sending");
    setError("");
    try {
      const prefix: string[] = [];
      if (values.postcode.trim()) prefix.push(`${s.postcodeLabel || "Postcode"}: ${values.postcode.trim()}`);
      if (!owned && values.need) prefix.push(`${needLabel}: ${values.need}`);
      const fullMessage = prefix.length > 0 ? `${prefix.join("\n")}\n\n${values.message}` : values.message;

      const response = await fetch("/api/storefront/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store?.id,
          subdomain,
          name: values.name,
          email: values.email,
          ...(owned && values.need ? { need: values.need } : {}),
          message: fullMessage,
          pc_hp: values.pc_hp,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Your enquiry could not be sent. Please try again.");
      }
      setState("sent");
    } catch (err) {
      setState("idle");
      setError(err instanceof Error ? err.message : "Your enquiry could not be sent. Please try again.");
    }
  }

  return (
    <Mark id="contact_page">
      <section className="ao-contact-section">
        <div className="ao-wrap">
          <div className="ao-contact-head">
            {s.eyebrow ? <p className="ao-mono">{s.eyebrow}</p> : null}
            <h1 className="ao-display ao-h1">{s.title}</h1>
            {s.intro ? <p className="ao-contact-intro">{s.intro}</p> : null}
          </div>

          {state === "sent" ? (
            <div className="ao-success-card" role="status">
              <div className="ao-success-head">
                <Check size={20} aria-hidden />
                <h2 className="ao-success-title">{s.successTitle || "Your enquiry is in."}</h2>
              </div>
              <p className="ao-success-body">{s.successText}</p>
              {s.successButtonLabel && successHref ? (
                <Link
                  className={`ao-pill ao-pill--dark ${successBtn.className}`.trim()}
                  style={successBtn.style}
                  href={successHref}
                >
                  <span>{s.successButtonLabel}</span>
                  <ArrowRight size={16} aria-hidden />
                </Link>
              ) : null}
            </div>
          ) : (
            <div className="ao-contact-grid">
              <form className="ao-form" onSubmit={submit}>
                {s.formTitle ? <h2 className="ao-note-title">{s.formTitle}</h2> : null}
                <input
                  className="ao-hp"
                  type="text"
                  name="pc_hp"
                  tabIndex={-1}
                  autoComplete="off"
                  data-1p-ignore="true"
                  data-lpignore="true"
                  aria-hidden="true"
                  value={values.pc_hp}
                  onChange={set("pc_hp")}
                />

                <label className="ao-field">
                  <span className="ao-field-label">{s.nameLabel}</span>
                  <input
                    className="ao-input"
                    type="text"
                    name="name"
                    autoComplete="name"
                    placeholder={String(s.namePlaceholder ?? "")}
                    required
                    maxLength={120}
                    value={values.name}
                    onChange={set("name")}
                  />
                </label>

                <label className="ao-field">
                  <span className="ao-field-label">{s.emailFieldLabel}</span>
                  <input
                    className="ao-input"
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder={String(s.emailPlaceholder ?? "")}
                    required
                    maxLength={160}
                    value={values.email}
                    onChange={set("email")}
                  />
                </label>

                {s.postcodeLabel ? (
                  <label className="ao-field">
                    <span className="ao-field-label">{s.postcodeLabel}</span>
                    <input
                      className="ao-input"
                      type="text"
                      name="postcode"
                      autoComplete="postal-code"
                      placeholder={String(s.postcodePlaceholder ?? "")}
                      maxLength={32}
                      value={values.postcode}
                      onChange={set("postcode")}
                    />
                  </label>
                ) : null}

                {needLabel && needOptions.length > 0 ? (
                  <label className="ao-field">
                    <span className="ao-field-label">{needLabel}</span>
                    <div className="ao-select-wrap">
                      <select className="ao-select" name="need" value={values.need} onChange={set("need")}>
                        <option value="">{s.needPlaceholder}</option>
                        {needOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={18} className="ao-select-icon" aria-hidden />
                    </div>
                  </label>
                ) : null}

                <label className="ao-field">
                  <span className="ao-field-label">{s.messageLabel}</span>
                  <textarea
                    className="ao-textarea"
                    name="message"
                    placeholder={String(s.messagePlaceholder ?? "")}
                    required
                    maxLength={3800}
                    value={values.message}
                    onChange={set("message")}
                  />
                </label>

                {error ? (
                  <p className="ao-form-error" role="alert">
                    {error}
                  </p>
                ) : null}

                <div>
                  <button
                    type="submit"
                    disabled={state === "sending"}
                    className={`ao-pill ao-pill--accent ${submitBtn.className}`.trim()}
                    style={submitBtn.style}
                  >
                    <span>{state === "sending" ? String(s.sendingLabel || "Sending...") : s.buttonLabel}</span>
                    <ArrowRight size={16} aria-hidden />
                  </button>
                </div>
              </form>

              <div>
                {s.noteTitle ? <h2 className="ao-note-title">{s.noteTitle}</h2> : null}
                {s.noteBody ? <p className="ao-note-body">{s.noteBody}</p> : null}

                {s.phone || s.email || s.location ? (
                  <div className="ao-contact-meta">
                    {s.phone ? (
                      <div>
                        <strong>{s.phoneLabel}: </strong>
                        <a href={`tel:${String(s.phone).replace(/[^+\d]/g, "")}`} style={{ color: "inherit" }}>
                          {s.phone}
                        </a>
                      </div>
                    ) : null}
                    {s.email ? (
                      <div>
                        <strong>{s.emailLabel}: </strong>
                        <a href={`mailto:${s.email}`} style={{ color: "inherit" }}>
                          {s.email}
                        </a>
                      </div>
                    ) : null}
                    {s.location ? (
                      <div>
                        <strong>{s.locationLabel}: </strong>
                        <span>{s.location}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </section>
      <LatestPostsBand />
      <CtaBand />
    </Mark>
  );
}
