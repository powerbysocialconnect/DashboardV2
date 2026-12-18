"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import {
  ContactCard,
  FaqList,
  FoldButton,
  foldButtonColour,
  HeadingWithAccent,
  Mark,
} from "./parts";
import { PAGE_PATHS, useFold } from "./useFold";

function ContactEnquiryForm() {
  const { content, isPreview } = useFold();
  const { store, subdomain } = useStorefront();
  const search = useSearchParams();
  const s = content.contact_form;
  const bc = foldButtonColour(s, "buttonLabel", "main");

  const topics: Array<{ value: string; label: string }> = Array.isArray(s.topics)
    ? s.topics
        .map((t: any) => ({
          value: String(t?.value ?? t?.label ?? "").trim(),
          label: String(t?.label ?? t?.value ?? "").trim(),
        }))
        .filter((t: any) => t.label)
    : [];

  const [values, setValues] = useState({
    name: "",
    email: "",
    phone: "",
    topic: "",
    message: "",
    pc_hp: "",
  });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    const qTopic = search?.get("topic");
    if (qTopic) setValues((now) => ({ ...now, topic: qTopic }));
  }, [search]);

  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((now) => ({ ...now, [key]: e.target.value }));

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
      const topicLabel = topics.find((t) => t.value === values.topic)?.label || values.topic;
      const msg = [
        topicLabel ? `Topic: ${topicLabel}` : "",
        values.phone ? `Phone: ${values.phone}` : "",
        values.message,
      ]
        .filter(Boolean)
        .join("\n\n");

      const response = await fetch("/api/storefront/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store?.id,
          subdomain,
          name: values.name,
          email: values.email,
          message: msg,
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
            <label htmlFor="c-name">{s.nameLabel}</label>
            <input
              id="c-name"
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
            <label htmlFor="c-email">{s.emailLabel}</label>
            <input
              id="c-email"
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
            <label htmlFor="c-phone">{s.phoneLabel}</label>
            <input
              id="c-phone"
              type="tel"
              name="phone"
              autoComplete="tel"
              placeholder={s.phonePlaceholder}
              maxLength={40}
              value={values.phone}
              onChange={set("phone")}
            />
          </div>
          {topics.length > 0 ? (
            <div className="field">
              <label htmlFor="c-topic">{s.topicLabel}</label>
              <div className="sel">
                <select id="c-topic" name="topic" value={values.topic} onChange={set("topic")}>
                  <option value="">{s.topicPlaceholder}</option>
                  {topics.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="ico" aria-hidden />
              </div>
            </div>
          ) : null}
          <div className="field">
            <label htmlFor="c-msg">{s.messageLabel}</label>
            <textarea
              id="c-msg"
              name="message"
              placeholder={s.messagePlaceholder}
              required
              maxLength={3800}
              value={values.message}
              onChange={set("message")}
            />
          </div>
          <button className={`btn btn--primary ${bc.className}`.trim()} style={bc.style} type="submit" disabled={state === "sending"}>
            {s.buttonLabel} <ArrowRight className="ico" aria-hidden />
          </button>
          {s.formNote ? <p className="form-note">{s.formNote}</p> : null}
          {error ? (
            <p className="form-status" role="alert">
              {error}
            </p>
          ) : null}
        </>
      )}
    </form>
  );
}

export default function ContactPage() {
  const { content, link } = useFold();
  const { contact_hero: hero, contact_form: form, contact_help: help, contact_faq: faq } = content;
  const helpCards: Array<{ title?: string; text?: string; topicValue?: string; buttonLabel?: string }> = Array.isArray(help.cards)
    ? help.cards.filter((c: any) => c?.title)
    : [];
  const faqItems = Array.isArray(faq.items) ? faq.items : [];
  const contactBase = link(PAGE_PATHS.contact);

  return (
    <>
      {hero?.enabled !== false ? (
        <Mark id="contact_hero">
          <section className="page-hero">
            <div className="wrap">
              {hero.eyebrow ? <p className="eyebrow">{hero.eyebrow}</p> : null}
              <h1>
                {hero.title} {hero.titleAccent ? <em>{hero.titleAccent}</em> : null}
              </h1>
              {hero.lede ? <p className="lede">{hero.lede}</p> : null}
            </div>
          </section>
        </Mark>
      ) : null}

      {form?.enabled !== false ? (
        <Mark id="contact_form">
          <section className="sec sec--story" id="form">
            <div className="wrap">
              <div className="sec-head sec-head--stack">
                {form.eyebrow ? <p className="eyebrow">{form.eyebrow}</p> : null}
                <HeadingWithAccent title={form.title} accent={form.titleAccent} />
              </div>
              <div className="form-grid">
                <ContactEnquiryForm />
                <ContactCard />
              </div>
            </div>
          </section>
        </Mark>
      ) : null}

      {help?.enabled !== false && helpCards.length > 0 ? (
        <Mark id="contact_help">
          <section className="sec sec--cocoa">
            <div className="wrap">
              <div className="sec-head sec-head--stack">
                {help.eyebrow ? <p className="eyebrow">{help.eyebrow}</p> : null}
                <HeadingWithAccent title={help.title} accent={help.titleAccent} />
              </div>
              <div className="help-grid">
                {helpCards.map((card, idx) => (
                  <article key={idx} className="help">
                    <h3>{card.title}</h3>
                    {card.text ? <p>{card.text}</p> : null}
                    <FoldButton
                      href={`${contactBase}?topic=${encodeURIComponent(card.topicValue || "general")}#form`}
                      label={card.buttonLabel}
                      variant="outline"
                      arrow="up"
                    />
                  </article>
                ))}
              </div>
            </div>
          </section>
        </Mark>
      ) : null}

      {faq?.enabled !== false && faqItems.length > 0 ? (
        <Mark id="contact_faq">
          <section className="sec sec--almond">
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
    </>
  );
}
