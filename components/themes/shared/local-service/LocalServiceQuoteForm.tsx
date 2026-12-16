"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, Clock, Mail, MapPin, Phone } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { SectionMark, telHref, type LocalServiceSectionProps } from "./LocalServiceShared";

export function LocalServiceQuoteForm({
  data,
  isPreview,
  sectionId = "quote_form",
  label,
  surface = true,
  className = "",
}: LocalServiceSectionProps) {
  const { store, subdomain, isPreview: framePreview } = useStorefront();
  const preview = Boolean(isPreview ?? framePreview);
  const [values, setValues] = useState({
    name: "",
    email: "",
    phone: "",
    area: "",
    need: "",
    message: "",
    pc_hp: "",
  });
  const [owned, setOwned] = useState<{ label: string; options: string[] } | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (preview || !store?.id) return;
    let cancelled = false;
    fetch(`/api/storefront/contact?storeId=${encodeURIComponent(store.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        const need = res?.need;
        if (!cancelled && need && Array.isArray(need.options) && need.options.length > 0) {
          setOwned({ label: String(need.label || ""), options: need.options.map(String) });
          setValues((now) => ({ ...now, need: "" }));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [preview, store?.id]);

  if (data.enabled === false) return null;

  const themeNeedLabel = String(data.serviceLabel ?? "").trim();
  const themeNeedOptions: string[] = (Array.isArray(data.serviceOptions) ? data.serviceOptions : [])
    .map((o: { label?: string }) => String(o?.label ?? "").trim())
    .filter(Boolean);
  const needLabel = owned ? owned.label || themeNeedLabel : themeNeedLabel;
  const needOptions = owned ? owned.options : themeNeedOptions;

  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setValues((now) => ({ ...now, [key]: e.target.value }));

  const btnColour = buttonColourProps(data, "buttonLabel", "main", {
    bg: "var(--pc-accent)",
    fg: "var(--pc-accent-text)",
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    if (preview) {
      setError(String(data.previewBlockedText || "This is a preview, so nothing is sent."));
      return;
    }
    setState("sending");
    setError("");
    try {
      const extraLines: string[] = [];
      if (values.phone.trim()) extraLines.push(`${data.phoneFieldLabel || "Phone"}: ${values.phone.trim()}`);
      if (values.area.trim()) extraLines.push(`${data.areaLabel || "Area"}: ${values.area.trim()}`);
      if (!owned && values.need) extraLines.push(`${needLabel}: ${values.need}`);
      const fullMessage = extraLines.length > 0 ? `${extraLines.join("\n")}\n\n${values.message}` : values.message;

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
        throw new Error(body.error || "Your message could not be sent. Please try again.");
      }
      setState("sent");
    } catch (err) {
      setState("idle");
      setError(err instanceof Error ? err.message : "Your message could not be sent. Please try again.");
    }
  }

  const phoneHref = telHref(data.phone);

  return (
    <SectionMark sectionId={sectionId} label={label} isPreview={preview}>
      <section className={`pc-ls-section ${surface ? "pc-ls-section--surface" : ""} ${className}`.trim()}>
        <div className="pc-ls-inner">
          <div className="pc-ls-contact-grid">
            <div>
              {data.eyebrow ? <p className="pc-ls-eyebrow">{data.eyebrow}</p> : null}
              {data.heading ? <h2 className="pc-ls-heading">{data.heading}</h2> : null}
              {data.intro ? <p className="pc-ls-intro">{data.intro}</p> : null}

              <div className="pc-ls-contact-details">
                {data.phone ? (
                  <div className="pc-ls-contact-row">
                    <Phone size={18} style={{ flexShrink: 0, marginTop: "2px" }} aria-hidden />
                    <div>
                      {data.phoneLabel ? <div className="pc-ls-price-note">{data.phoneLabel}</div> : null}
                      {phoneHref ? (
                        <a href={phoneHref} style={{ color: "inherit", fontWeight: 600, textDecoration: "none" }}>
                          {data.phone}
                        </a>
                      ) : (
                        <span>{data.phone}</span>
                      )}
                    </div>
                  </div>
                ) : null}

                {data.email ? (
                  <div className="pc-ls-contact-row">
                    <Mail size={18} style={{ flexShrink: 0, marginTop: "2px" }} aria-hidden />
                    <div>
                      {data.emailLabel ? <div className="pc-ls-price-note">{data.emailLabel}</div> : null}
                      <a href={`mailto:${data.email}`} style={{ color: "inherit", fontWeight: 600, textDecoration: "none" }}>
                        {data.email}
                      </a>
                    </div>
                  </div>
                ) : null}

                {data.hours ? (
                  <div className="pc-ls-contact-row">
                    <Clock size={18} style={{ flexShrink: 0, marginTop: "2px" }} aria-hidden />
                    <div>
                      {data.hoursLabel ? <div className="pc-ls-price-note">{data.hoursLabel}</div> : null}
                      <span>{data.hours}</span>
                    </div>
                  </div>
                ) : null}

                {data.location ? (
                  <div className="pc-ls-contact-row">
                    <MapPin size={18} style={{ flexShrink: 0, marginTop: "2px" }} aria-hidden />
                    <div>
                      {data.locationLabel ? <div className="pc-ls-price-note">{data.locationLabel}</div> : null}
                      <span>{data.location}</span>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <form className="pc-ls-form" onSubmit={submit}>
              {data.formTitle ? <h3 className="pc-ls-card-title" style={{ fontSize: "1.35rem" }}>{data.formTitle}</h3> : null}

              {state === "sent" ? (
                <p className="pc-ls-form-note" role="status">
                  {data.successText || "Thank you. Your request has been sent."}
                </p>
              ) : (
                <>
                  <input
                    className="pc-ls-hp"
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

                  <label className="pc-ls-field">
                    <span>{data.nameLabel || "Your name"}</span>
                    <input className="pc-ls-input" type="text" name="name" autoComplete="name" required maxLength={120} value={values.name} onChange={set("name")} />
                  </label>

                  <label className="pc-ls-field">
                    <span>{data.emailFieldLabel || "Email address"}</span>
                    <input className="pc-ls-input" type="email" name="email" autoComplete="email" required maxLength={160} value={values.email} onChange={set("email")} />
                  </label>

                  {data.phoneFieldLabel ? (
                    <label className="pc-ls-field">
                      <span>{data.phoneFieldLabel}</span>
                      <input className="pc-ls-input" type="tel" name="phone" autoComplete="tel" maxLength={40} value={values.phone} onChange={set("phone")} />
                    </label>
                  ) : null}

                  {data.areaLabel ? (
                    <label className="pc-ls-field">
                      <span>{data.areaLabel}</span>
                      <input className="pc-ls-input" type="text" name="area" maxLength={80} value={values.area} onChange={set("area")} />
                    </label>
                  ) : null}

                  {needLabel && needOptions.length > 0 ? (
                    <label className="pc-ls-field">
                      <span>{needLabel}</span>
                      <select className="pc-ls-select" name="need" value={values.need} onChange={set("need")}>
                        <option value="">{data.servicePlaceholder || "Choose an option"}</option>
                        {needOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  <label className="pc-ls-field">
                    <span>{data.messageLabel || "Tell us about the job"}</span>
                    <textarea className="pc-ls-textarea" name="message" required maxLength={3800} value={values.message} onChange={set("message")} />
                  </label>

                  {error ? (
                    <p className="pc-ls-form-note" role="alert">
                      {error}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={state === "sending"}
                    className={`pc-ls-btn pc-ls-btn--main ${btnColour.className}`.trim()}
                    style={btnColour.style}
                  >
                    <span>{state === "sending" ? String(data.sendingLabel || "Sending...") : data.buttonLabel || "Send request"}</span>
                    <ArrowRight size={16} aria-hidden />
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      </section>
    </SectionMark>
  );
}
