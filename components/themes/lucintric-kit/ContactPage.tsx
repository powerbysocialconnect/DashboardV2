"use client";

/**
 * Contact: the shop's own form beside a customer care card. It posts to the same address as
 * every theme's form, so messages arrive in Messages; an order number goes in front of the text.
 */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { PageHeading } from "@/components/themes/shared/PageHeading";
import { editable, kitHref, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import Crumbs from "./Crumbs";

const EMPTY = { name: "", email: "", order: "", message: "", need: "", pc_hp: "" };

export default function ContactPage({ section }: PageViewData["contact"]) {
  const { store, isPreview, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  const w = useKitSection("contact_words");
  const [values, setValues] = useState(EMPTY);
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
    id: `lc-contact-${key}`,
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
            message: order ? `${str(w.orderLabel, "Order number")}: ${order}\n\n${values.message}` : values.message,
            need: values.need || undefined,
            pc_hp: values.pc_hp,
          }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || str(w.errorText));
        }
      }
      setValues(EMPTY);
      setState("sent");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : str(w.errorText));
      setState("idle");
    }
  }

  const heading = str(section.form_heading) || str(w.title, "Contact");
  const intro = str(section.intro) || str(w.intro);
  const email = str(section.email) || str(w.careEmail);
  const phone = str(section.phone);
  const hours = str(w.careHours);
  const location = str(section.address) || str(w.careLocation);
  const image = str(w.cardImage);
  // Each help link shows only when it leads somewhere.
  const links = [
    { key: "deliveryLabel", label: str(w.deliveryLabel), url: w.deliveryLink },
    { key: "returnsLabel", label: str(w.returnsLabel), url: w.returnsLink },
  ]
    .filter((l) => l.label && (isPreview || !isUnpublishedPageLink(l.url, settings?.publishedPageSlugs)))
    .map((l) => ({ ...l, href: kitHref(l.url, getStoreLink) }))
    .filter((l) => l.href);

  return (
    <section id={str(section.id) || "contact"} className="lc-contact lc-wrap">
      <Crumbs trail={[{ label: str(w.homeLabel, "Home"), href: getStoreLink("/") }, { label: str(w.crumbLabel, "Contact") }]} />
      <div className="lc-contact-grid">
        <div>
          <PageHeading as="h1" data-editor-field={isPreview ? "form_heading" : undefined}>
            {heading}
          </PageHeading>
          {intro ? <p className="lc-contact-intro">{intro}</p> : null}
          <form className="lc-form" onSubmit={send}>
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="lc-contact-pc_hp">{str(w.trapLabel)}</label>
              <input type="text" name="pc_hp" tabIndex={-1} autoComplete="off" data-1p-ignore="true" data-lpignore="true" {...bind("pc_hp")} />
            </div>
            <label>
              {str(w.nameLabel, "Name")}
              <input type="text" required autoComplete="name" {...bind("name")} />
            </label>
            <label>
              {str(w.emailLabel, "Email")}
              <input type="email" required autoComplete="email" {...bind("email")} />
            </label>
            {need ? (
              <label className="lc-full">
                {need.label}
                <select {...bind("need")}>
                  <option value="">{str(w.needPlaceholder)}</option>
                  {need.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {w.showOrder !== false && w.showOrder !== "false" ? (
              <label className="lc-full">
                <span>
                  {str(w.orderLabel, "Order number")}
                  {str(w.optionalLabel) ? <em> ({str(w.optionalLabel)})</em> : null}
                </span>
                <input type="text" maxLength={60} {...bind("order")} />
              </label>
            ) : null}
            <label className="lc-full">
              {str(w.messageLabel, "Message")}
              <textarea required rows={6} {...bind("message")} />
            </label>
            {error ? (
              <p role="alert" className="lc-full lc-error">
                {error}
              </p>
            ) : null}
            <p role="status" className="lc-full lc-status">
              {state === "sent" ? str(w.sentText) : ""}
            </p>
            <button type="submit" className="lc-button" disabled={state === "sending"}>
              {str(section.submit_label) || str(w.sendLabel, "Send message")}
              <ArrowUpRight aria-hidden="true" />
            </button>
          </form>
        </div>
        <aside className="lc-care">
          {image ? <img src={image} alt={str(w.cardImageAlt)} /> : null}
          <div>
            <h2 {...editable(isPreview, "cardHeading")}>{str(w.cardHeading)}</h2>
            {email ? (
              <p>
                <a href={`mailto:${email}`}>{email}</a>
              </p>
            ) : null}
            {phone ? (
              <p>
                <a href={`tel:${phone}`}>{phone}</a>
              </p>
            ) : null}
            {hours ? <p>{hours}</p> : null}
            {location ? <p>{location}</p> : null}
            {links.length ? (
              <nav>
                {links.map((l) => (
                  <Link key={l.key} href={l.href}>
                    <span {...editable(isPreview, l.key)}>{l.label}</span>
                    <ArrowUpRight aria-hidden="true" />
                  </Link>
                ))}
              </nav>
            ) : null}
          </div>
        </aside>
      </div>
    </section>
  );
}
