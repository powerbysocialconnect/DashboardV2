"use client";

import React, { useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import {
  BannerSection,
  ContactCard,
  FaqList,
  foldButtonColour,
  HeadingWithAccent,
  Mark,
} from "./parts";
import { useFold } from "./useFold";

function BookingRequestForm() {
  const { content, isPreview } = useFold();
  const { store, subdomain } = useStorefront();
  const s = content.visit_booking;
  const bc = foldButtonColour(s, "buttonLabel", "main");

  const [values, setValues] = useState({
    name: "",
    email: "",
    phone: "",
    date: "",
    time: "",
    party: "",
    notes: "",
    pc_hp: "",
  });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((now) => ({ ...now, [key]: e.target.value }));

  const today = new Date().toLocaleDateString("en-CA");
  const times: string[] = Array.isArray(s.times) ? s.times.map((t: any) => String(t?.label ?? t ?? "").trim()).filter(Boolean) : [];
  const partySizes: string[] = Array.isArray(s.partySizes)
    ? s.partySizes.map((p: any) => String(p?.label ?? p ?? "").trim()).filter(Boolean)
    : [];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    if (isPreview) {
      setError("This is a preview, so nothing is sent.");
      return;
    }
    setState("sending");
    setError("");
    try {
      const lines = [
        "Table booking request",
        values.phone ? `Phone: ${values.phone}` : "",
        values.date ? `Date: ${values.date}` : "",
        values.time ? `Time: ${values.time}` : "",
        values.party ? `Party size: ${values.party}` : "",
        values.notes ? `Notes: ${values.notes}` : "",
      ].filter(Boolean);

      const response = await fetch("/api/storefront/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store?.id,
          subdomain,
          name: values.name,
          email: values.email,
          message: lines.join("\n"),
          pc_hp: values.pc_hp,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Your request could not be sent. Please try again.");
      }
      setState("sent");
    } catch (err) {
      setState("idle");
      setError(err instanceof Error ? err.message : "Your request could not be sent. Please try again.");
    }
  }

  return (
    <form className="card card--form" onSubmit={onSubmit}>
      {state === "sent" ? (
        <p className="form-status" role="status">
          {s.successText}
        </p>
      ) : (
        <>
          <input
            className="fold-hp"
            type="text"
            name="pc_hp"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={values.pc_hp}
            onChange={set("pc_hp")}
          />
          <div className="field">
            <label htmlFor="v-name">{s.nameLabel}</label>
            <input
              id="v-name"
              name="name"
              autoComplete="name"
              placeholder={s.namePlaceholder}
              required
              maxLength={120}
              value={values.name}
              onChange={set("name")}
            />
          </div>
          <div className="field">
            <label htmlFor="v-email">{s.emailLabel}</label>
            <input
              id="v-email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder={s.emailPlaceholder}
              required
              maxLength={160}
              value={values.email}
              onChange={set("email")}
            />
          </div>
          <div className="field">
            <label htmlFor="v-phone">{s.phoneLabel}</label>
            <input
              id="v-phone"
              type="tel"
              name="phone"
              autoComplete="tel"
              placeholder={s.phonePlaceholder}
              maxLength={40}
              value={values.phone}
              onChange={set("phone")}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="v-date">{s.dateLabel}</label>
              <input id="v-date" type="date" name="date" min={today} required value={values.date} onChange={set("date")} />
            </div>
            <div className="field">
              <label htmlFor="v-time">{s.timeLabel}</label>
              <div className="sel">
                <select id="v-time" name="time" required value={values.time} onChange={set("time")}>
                  <option value="">{s.timePlaceholder}</option>
                  {times.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <ChevronDown className="ico" aria-hidden />
              </div>
            </div>
          </div>
          <div className="field">
            <label htmlFor="v-party">{s.partyLabel}</label>
            <div className="sel">
              <select id="v-party" name="party" required value={values.party} onChange={set("party")}>
                <option value="">{s.partyPlaceholder}</option>
                {partySizes.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <ChevronDown className="ico" aria-hidden />
            </div>
          </div>
          <div className="field">
            <label htmlFor="v-notes">{s.notesLabel}</label>
            <textarea
              id="v-notes"
              name="notes"
              placeholder={s.notesPlaceholder}
              maxLength={1000}
              value={values.notes}
              onChange={set("notes")}
            />
          </div>
          <button className={`btn btn--primary ${bc.className}`.trim()} style={bc.style} type="submit" disabled={state === "sending"}>
            {s.buttonLabel} <ArrowRight className="ico" aria-hidden />
          </button>
          {s.formNote ? <p className="form-note">{s.formNote}</p> : null}
          <p className="form-status" role="alert">
            {error}
          </p>
        </>
      )}
    </form>
  );
}

export default function VisitPage() {
  const { content } = useFold();
  const { visit_hero: hero, visit_booking: booking, visit_map: map, visit_faq: faq, footer: ft } = content;

  const address = [ft.addressLine1, ft.addressLine2].map((v) => String(v ?? "").trim()).filter(Boolean).join(" ");
  const mapsUrl = address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : "";
  const hasMap = Boolean(address || map.image);
  const faqItems = Array.isArray(faq.items) ? faq.items : [];

  return (
    <>
      {hero?.enabled !== false ? (
        <Mark id="visit_hero">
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

      {booking?.enabled !== false ? (
        <Mark id="visit_booking">
          <section className="sec sec--story">
            <div className="wrap">
              <div className="sec-head sec-head--stack">
                {booking.eyebrow ? <p className="eyebrow">{booking.eyebrow}</p> : null}
                <HeadingWithAccent title={booking.title} accent={booking.titleAccent} />
              </div>
              <div className="form-grid">
                <BookingRequestForm />
                <ContactCard />
              </div>
            </div>
          </section>
        </Mark>
      ) : null}

      {map?.enabled !== false && hasMap ? (
        <Mark id="visit_map">
          <section className="sec map-sec sec--oat">
            <div className="wrap">
              <div className="sec-head sec-head--stack">
                {map.eyebrow ? <p className="eyebrow">{map.eyebrow}</p> : null}
                <HeadingWithAccent title={map.title} accent={map.titleAccent} />
              </div>
              <div className="map" role="img" aria-label={map.caption || "Illustrative map"}>
                {map.image ? (
                  <img src={map.image} alt={map.caption || "Illustrative map"} loading="lazy" />
                ) : (
                  <svg viewBox="0 0 1440 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                    <rect className="map-bg" width="1440" height="520" />
                    <path className="map-road" d="M0 40 C 200 60, 320 110, 480 210 S 700 300, 860 260 S 1180 170, 1440 150" strokeWidth="18" />
                    <path className="map-road" d="M0 290 C 240 280, 340 300, 520 340 S 780 350, 1020 320 S 1300 300, 1440 310" strokeWidth="16" />
                    <path className="map-road" d="M1440 420 C 1200 420, 1040 452, 860 470 S 470 490, 280 520" strokeWidth="22" />
                    <path className="map-road" d="M430 0 C 470 90, 520 160, 560 230 S 610 360, 640 520" strokeWidth="14" />
                    <path className="map-road" d="M1040 0 C 1010 80, 980 150, 1000 240 S 1060 380, 1110 520" strokeWidth="14" />
                    <path className="map-road" d="M160 0 C 190 90, 130 170, 60 260" strokeWidth="10" />
                    <path className="map-park" d="M0 420 L 0 520 L 160 520 C 120 480, 60 440, 0 420 Z" />
                    <path className="map-park" d="M1180 0 L 1440 0 L 1440 80 C 1360 60, 1270 40, 1180 0 Z" />
                    <path className="map-park" d="M980 430 L 1100 410 L 1140 440 L 1020 470 Z" />
                  </svg>
                )}
                {map.pinLabel && mapsUrl ? (
                  <a className="map-pin" href={mapsUrl} target="_blank" rel="noopener noreferrer">
                    {map.pinLabel}
                  </a>
                ) : map.pinLabel ? (
                  <span className="map-pin">{map.pinLabel}</span>
                ) : null}
              </div>
              {map.caption || (mapsUrl && map.directionsLabel) ? (
                <div className="map-foot">
                  <span>{map.caption}</span>
                  {mapsUrl && map.directionsLabel ? (
                    <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                      {map.directionsLabel}
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>
        </Mark>
      ) : null}

      {faq?.enabled !== false && faqItems.length > 0 ? (
        <Mark id="visit_faq">
          <section className="sec sec--story">
            <div className="wrap faq-grid">
              <div>
                {faq.eyebrow ? <p className="eyebrow">{faq.eyebrow}</p> : null}
                <HeadingWithAccent title={faq.title} accent={faq.titleAccent} />
              </div>
              <FaqList items={faqItems} />
            </div>
          </section>
        </Mark>
      ) : null}

      <BannerSection id="visit_banner" />
    </>
  );
}
