"use client";

/**
 * Motion's contact page: the home hero's framed photo with the form in its white card.
 * It posts to the same address as every theme's form, so messages arrive in Messages.
 * The page's own words win; the theme's "Contact page" section fills in the rest.
 */
import React, { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { PageHeading } from "@/components/themes/shared/PageHeading";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";

const WORDS = "contact_words";
/** A website without a shop has no items or orders to ask about. */
const SITE_INTRO = "Send us a message.";
const EMPTY = { name: "", email: "", need: "", message: "", pc_hp: "" };

export default function MotionContact({ section }: PageViewData["contact"]) {
  const { store, isPreview, isSiteMode, themeDef } = useStorefront();
  const saved = useKitSection(WORDS);
  const defaults = themeDef?.editableSections.find((s) => s.id === WORDS)?.fields;
  const original = (key: string) => str(defaults?.find((f) => f.key === key)?.defaultValue);
  /** Saved text, cleared text included; the theme's default only where nothing was ever saved. */
  const pick = (value: unknown, key: string) => (typeof value === "string" ? value : original(key));
  /** Words the form cannot work without: a cleared box goes back to the theme's default. */
  const required = (value: unknown, key: string) => str(value).trim() || original(key);
  const w = {
    image: pick(saved.image, "image"),
    imageAlt: pick(saved.imageAlt, "imageAlt"),
    title: pick(saved.title, "title"),
    intro: pick(saved.intro, "intro"),
    nameLabel: required(saved.nameLabel, "nameLabel"),
    emailLabel: required(saved.emailLabel, "emailLabel"),
    needPlaceholder: required(saved.needPlaceholder, "needPlaceholder"),
    messageLabel: required(saved.messageLabel, "messageLabel"),
    sendLabel: required(saved.sendLabel, "sendLabel"),
    sendingLabel: required(saved.sendingLabel, "sendingLabel"),
    sentText: required(saved.sentText, "sentText"),
    errorText: required(saved.errorText, "errorText"),
    detailEmailLabel: required(saved.detailEmailLabel, "detailEmailLabel"),
    detailPhoneLabel: required(saved.detailPhoneLabel, "detailPhoneLabel"),
    detailAddressLabel: required(saved.detailAddressLabel, "detailAddressLabel"),
  };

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

  const bind = (key: keyof typeof EMPTY) => ({
    id: `motion-contact-${key}`,
    name: key,
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const next = e.target.value;
      setValues((v) => ({ ...v, [key]: next }));
      if (state === "sent") setState("idle");
    },
  });

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setError("");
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
            message: values.message,
            need: values.need || undefined,
            pc_hp: values.pc_hp,
          }),
        }).catch(() => null);
        if (!res?.ok) {
          const json = await res?.json().catch(() => null);
          setError(str(json?.error) || w.errorText);
          setState("idle");
          return;
        }
      }
      setValues(EMPTY);
      setState("sent");
    } catch {
      setError(w.errorText);
      setState("idle");
    }
  }

  const ownHeading = str(section.form_heading).trim();
  const ownIntro = str(section.intro).trim();
  const heading = ownHeading || w.title;
  const intro = ownIntro || (isSiteMode && w.intro === original("intro") ? SITE_INTRO : w.intro);
  const submitLabel = str(section.submit_label).trim() || w.sendLabel;
  const email = str(section.email).trim();
  const phone = str(section.phone).trim();
  const details = [
    { key: "email", label: w.detailEmailLabel, value: email, href: `mailto:${email}` },
    { key: "phone", label: w.detailPhoneLabel, value: phone, href: `tel:${phone.replace(/[^\d+]/g, "")}` },
    { key: "address", label: w.detailAddressLabel, value: str(section.address).trim(), href: "" },
  ].filter((d) => d.value);

  /** In the editor, a click on the theme's own words or photo opens the "Contact page" section. */
  const words = isPreview ? { "data-editor-section": WORDS } : {};

  return (
    <section
      id={str(section.id) || "contact"}
      data-motion-contact=""
      data-photo={w.image ? "yes" : "no"}
    >
      <div className="mc-frame">
        {w.image ? (
          <div className="mc-photo" {...words}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={w.image} alt={w.imageAlt} {...editable(isPreview, "image")} />
          </div>
        ) : null}
        <div className="mc-card">
          {heading ? (
            <div {...(ownHeading ? {} : words)}>
              <PageHeading
                as={isSiteMode ? "h2" : "h1"}
                className="pc-heading mc-title"
                {...editable(isPreview, ownHeading ? "form_heading" : "title")}
              >
                {heading}
              </PageHeading>
            </div>
          ) : null}
          {intro ? (
            <div {...(ownIntro ? {} : words)}>
              <p className="mc-intro" {...editable(isPreview, "intro")}>
                {intro}
              </p>
            </div>
          ) : null}

          <form className="mc-form" onSubmit={send} {...words}>
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="motion-contact-pc_hp">Leave this field empty</label>
              <input type="text" tabIndex={-1} autoComplete="off" data-1p-ignore="true" data-lpignore="true" {...bind("pc_hp")} />
            </div>
            <div>
              <label htmlFor="motion-contact-name" {...editable(isPreview, "nameLabel")}>
                {w.nameLabel}
              </label>
              <input type="text" required autoComplete="name" {...bind("name")} />
            </div>
            <div>
              <label htmlFor="motion-contact-email" {...editable(isPreview, "emailLabel")}>
                {w.emailLabel}
              </label>
              <input type="email" required autoComplete="email" {...bind("email")} />
            </div>
            {need ? (
              <div>
                <label htmlFor="motion-contact-need">{need.label}</label>
                <div className="mc-select">
                  <select {...bind("need")}>
                    <option value="">{w.needPlaceholder}</option>
                    {need.options.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={18} strokeWidth={1.5} aria-hidden="true" />
                </div>
              </div>
            ) : null}
            <div>
              <label htmlFor="motion-contact-message" {...editable(isPreview, "messageLabel")}>
                {w.messageLabel}
              </label>
              <textarea required rows={4} {...bind("message")} />
            </div>
            {error ? (
              <p role="alert" className="mc-note">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={state === "sending"}
              className="mc-send bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)]"
            >
              {state === "sending" ? w.sendingLabel : submitLabel}
            </button>
            <p role="status" className={state === "sent" ? "mc-note" : "sr-only"}>
              {state === "sent" ? w.sentText : ""}
            </p>
          </form>

          {details.length ? (
            <dl className="mc-details">
              {details.map((d) => (
                <div key={d.key}>
                  <dt>{d.label}</dt>
                  <dd>{d.href ? <a href={d.href}>{d.value}</a> : d.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>
    </section>
  );
}