"use client";

/**
 * Get in touch: the owner page's contact form. It posts to the same address as every
 * theme's form, so messages arrive in Messages; an order number goes in front of the text.
 */
import { PageHeading } from "@/components/themes/shared/PageHeading";
import React, { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import LatestPosts from "./LatestPosts";

export default function ContactPage({ section }: PageViewData["contact"]) {
  const { store, isPreview } = useStorefront();
  const w = useKitSection("contact_words");
  const latest = useKitSection("latest_posts");
  const [values, setValues] = useState({ name: "", email: "", order: "", message: "", need: "", pc_hp: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const [need, setNeed] = useState<{ label: string; options: string[] } | null>(null);
  const storeId = store?.id;

  useEffect(() => {
    if (!storeId || isPreview) return;
    let cancelled = false;
    fetch(`/api/storefront/contact?storeId=${encodeURIComponent(storeId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.need?.options?.length) setNeed(json.need);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storeId, isPreview]);

  const bind = (key: keyof typeof values) => ({
    id: `pg-contact-${key}`,
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setValues((v) => ({ ...v, [key]: e.target.value }));
      if (state === "sent") setState("idle");
    },
  });

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setError("");
    const order = values.order.trim();
    try {
      // The design preview never sends anything.
      if (!isPreview) {
        const res = await fetch("/api/storefront/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storeId,
            subdomain: store?.subdomain,
            name: values.name,
            email: values.email,
            message: order ? `${str(w.orderPlaceholder)}: ${order}\n\n${values.message}` : values.message,
            need: values.need || undefined,
            pc_hp: values.pc_hp,
          }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || str(w.errorText));
        }
      }
      setValues({ name: "", email: "", order: "", message: "", need: "", pc_hp: "" });
      setState("sent");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : str(w.errorText));
      setState("idle");
    }
  }

  const intro = str(section.intro) || str(w.intro);
  const details = [
    { value: str(section.email), href: `mailto:${str(section.email)}` },
    { value: str(section.phone), href: `tel:${str(section.phone)}` },
    { value: str(section.address), href: "" },
  ].filter((d) => d.value);

  return (
    <>
    <section id={str(section.id) || "contact"} className="pg-page pg-contact kit-wrap">
      {str(section.form_heading) ? (
        <PageHeading as="h1" className="pg-page-title pc-heading" data-editor-field={isPreview ? "form_heading" : undefined}>
          {str(section.form_heading)}
        </PageHeading>
      ) : null}
      {intro ? <p className="pg-page-intro">{intro}</p> : null}
      <div className="pg-contact-cols">
        <form className="pg-form" onSubmit={send}>
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="pg-contact-pc_hp">{str(w.trapLabel)}</label>
            <input type="text" name="pc_hp" tabIndex={-1} autoComplete="off" data-1p-ignore="true" data-lpignore="true" {...bind("pc_hp")} />
          </div>
          <label htmlFor="pg-contact-name">{str(w.nameLabel)}</label>
          <input type="text" required autoComplete="name" placeholder={str(w.namePlaceholder)} {...bind("name")} />
          <label htmlFor="pg-contact-email">{str(w.emailLabel)}</label>
          <input type="email" required autoComplete="email" placeholder={str(w.emailPlaceholder)} {...bind("email")} />
          {need ? (
            <>
              <label htmlFor="pg-contact-need">{need.label}</label>
              <select {...bind("need")}>
                <option value="">{str(w.needPlaceholder)}</option>
                {need.options.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </>
          ) : null}
          {w.showOrder !== false && w.showOrder !== "false" ? (
            <>
              <label htmlFor="pg-contact-order">{str(w.orderLabel)}</label>
              <input type="text" maxLength={60} placeholder={str(w.orderPlaceholder)} {...bind("order")} />
            </>
          ) : null}
          <label htmlFor="pg-contact-message">{str(w.messageLabel)}</label>
          <textarea required rows={4} placeholder={str(w.messagePlaceholder)} {...bind("message")} />
          {error ? <p role="alert">{error}</p> : null}
          <p role="status" className="pg-form-status">
            {state === "sent" ? str(w.sentText) : ""}
          </p>
          <button type="submit" className="pg-form-send" disabled={state === "sending"}>
            <span>{str(section.submit_label) || str(w.sendLabel)}</span>
            <ArrowRight size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </form>
        {details.length ? (
          <ul className="pg-contact-details">
            {details.map((d) => (
              <li key={d.value}>{d.href ? <a href={d.href}>{d.value}</a> : <span>{d.value}</span>}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
    {latest.type && latest.enabled !== false ? <LatestPosts s={latest} /> : null}
    </>
  );
}
