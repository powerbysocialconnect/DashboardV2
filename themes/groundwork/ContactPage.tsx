"use client";

import React, { useEffect, useState } from "react";
import { ArrowUpRight, ChevronDown, Mail, MapPin, Phone } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { Mark, Photo, TwoTone, pillColour, useSocials } from "./parts";
import { usePortfolio } from "./usePortfolio";

/**
 * Sends to the owner's inbox through the storefront contact route.
 * "What do you need?": the owner's own choices (dashboard, read from the contact route) are sent as `need`.
 * Without those, the theme's editable choices are folded into the message text.
 */
function EnquiryForm() {
  const { content } = usePortfolio();
  const s = content.contact_page;
  const pc = pillColour(s as Record<string, unknown>, "buttonLabel", "dark");
  const { store, subdomain, isPreview } = useStorefront();
  const [values, setValues] = useState({ name: "", email: "", need: "", message: "", pc_hp: "" });
  const [owned, setOwned] = useState<{ label: string; options: string[] } | null>(null);
  useEffect(() => {
    if (isPreview || !store?.id) return;
    let cancelled = false;
    fetch(`/api/storefront/contact?storeId=${encodeURIComponent(store.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const need = data?.need;
        if (!cancelled && need && Array.isArray(need.options) && need.options.length > 0) {
          setOwned({ label: String(need.label || ""), options: need.options.map(String) });
          // A pick made from the theme's own choices may not be one of the owner's, so start again.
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
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((now) => ({ ...now, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    // The demo and editor preview never send, and never claim to have sent.
    if (isPreview) {
      setError("This is a preview, so nothing is sent.");
      return;
    }
    setState("sending");
    setError("");
    try {
      const response = await fetch("/api/storefront/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store?.id,
          subdomain,
          name: values.name,
          email: values.email,
          // The owner's own choices go in `need`; the theme's own choices stay in the message text.
          ...(owned && values.need ? { need: values.need } : {}),
          message: !owned && values.need ? `${needLabel}: ${values.need}\n\n${values.message}` : values.message,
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

  return (
    <form className="form" onSubmit={submit}>
      <h2 className="h2">{s.formTitle}</h2>
      {state === "sent" ? (
        <p className="form-note" role="status">{s.successText}</p>
      ) : (
        <>
          <input className="hp" type="text" name="pc_hp" tabIndex={-1} autoComplete="off" data-1p-ignore="true" data-lpignore="true" aria-hidden="true" value={values.pc_hp} onChange={set("pc_hp")} />
          <label>
            <span>{s.nameLabel}</span>
            <input type="text" name="name" autoComplete="name" required maxLength={120} value={values.name} onChange={set("name")} />
          </label>
          <label>
            <span>{s.emailFieldLabel}</span>
            <input type="email" name="email" autoComplete="email" required maxLength={160} value={values.email} onChange={set("email")} />
          </label>
          {needLabel && needOptions.length > 0 ? (
            <label>
              <span>{needLabel}</span>
              <span className="sel">
                <select name="need" value={values.need} onChange={set("need")}>
                  <option value="">{s.needPlaceholder}</option>
                  {needOptions.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
                <ChevronDown className="ic ic-sm" aria-hidden />
              </span>
            </label>
          ) : null}
          <label>
            <span>{s.messageLabel}</span>
            <textarea name="message" required maxLength={3800} value={values.message} onChange={set("message")} />
          </label>
          {error ? <p className="form-note" role="alert">{error}</p> : null}
          <button className={`pill pill-dark${pc.className}`} style={pc.style} type="submit" disabled={state === "sending"}>
            <span>{s.buttonLabel}</span>
            <span className="pill-dot" style={pc.dotStyle}>
              <ArrowUpRight className="ic ic-sm" aria-hidden />
            </span>
          </button>
        </>
      )}
    </form>
  );
}

export default function ContactPage() {
  const { content } = usePortfolio();
  const s = content.contact_page;
  const socials = useSocials();
  const details = [
    { Icon: Mail, label: s.emailLabel, value: s.email, href: s.email ? `mailto:${s.email}` : "" },
    { Icon: Phone, label: s.phoneLabel, value: s.phone, href: s.phone ? `tel:${String(s.phone).replace(/\s+/g, "")}` : "" },
    { Icon: MapPin, label: s.locationLabel, value: s.location, href: "" },
  ].filter((d) => d.value);

  return (
    <>
      <Mark id="contact_page">
        <section className="intro">
          <p className="label">{s.eyebrow}</p>
          <h1 className="h1">
            <TwoTone first={s.title} second={s.titleAccent} />
          </h1>
          <p className="intro-text">{s.intro}</p>
        </section>
      </Mark>
      <Mark id="contact_page">
        <section className="contact-grid">
          <div className="contact-info">
            <ul className="info-list">
              {details.map(({ Icon, label, value, href }) => (
                <li key={label}>
                  <span className="chip-ic">
                    <Icon className="ic ic-sm" strokeWidth={1.6} aria-hidden />
                  </span>
                  <div>
                    <p className="label">{label}</p>
                    <p className="info-v">{href ? <a href={href}>{value}</a> : value}</p>
                  </div>
                </li>
              ))}
            </ul>
            {socials.length > 0 ? (
              <p className="soc-links">
                {socials.map(({ key, label, url }) => (
                  <a key={key} href={url || undefined} target="_blank" rel="noopener noreferrer">
                    {label}
                    <ArrowUpRight className="ic ic-xs" strokeWidth={1.6} aria-hidden />
                  </a>
                ))}
              </p>
            ) : null}
            {s.photo ? <Photo className="contact-photo" src={s.photo} alt={s.photoAlt} /> : null}
          </div>
          <EnquiryForm />
        </section>
      </Mark>
    </>
  );
}
