"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Award, ChevronDown, ImagePlus, MessageSquareQuote } from "lucide-react";
import { cn } from "@/lib/utils";
import { isCommerceHref, isSiteModeStore } from "@/lib/themes/siteMode";
import { useStorefrontOptional, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { liveCollectionTiles, socialGridImages } from "@/lib/themes/liveSectionContent";
import { RichText } from "./RichText";
import type { PageSection } from "@/types/database";

export function TextSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const body = section.content ?? section.body ?? "";
  const heading = section.heading;
  return (
    <section className="mx-auto max-w-3xl px-6 py-16 md:py-24">
      {heading && (
        <h2 data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-2xl font-black uppercase tracking-tight md:text-3xl text-[var(--pc-text)] mb-6">
          {heading}
        </h2>
      )}
      <RichText doc={section.content_doc} fallbackText={String(body)} />
    </section>
  );
}

export function ImageTextSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const getStoreLink = useStoreLink();
  const isLeftImage = (section.image_position ?? section.imagePosition) !== "right";
  const imageUrl = section.image_url ?? section.image;
  const body = section.content ?? section.body ?? "";
  const ctaLabel = section.ctaLabel;
  const ctaLink = section.ctaLink || "/collections/all";

  if (section.variant === "banner") {
    return (
      <section className="mx-auto max-w-[1440px] px-5 md:px-[54px] my-10 md:my-[52px]">
        <div
          className={cn(
            "grid md:grid-cols-[minmax(0,650px)_1fr] bg-[var(--pc-surface)]",
            !isLeftImage && "md:[direction:rtl]"
          )}
        >
          <div className="aspect-[650/274] md:aspect-auto md:min-h-[274px] overflow-hidden md:[direction:ltr]">
            {imageUrl && (
              <img src={imageUrl} alt={section.imageAlt || ""} className="h-full w-full object-cover" />
            )}
          </div>
          <div className="px-5 py-7 md:px-11 md:pt-9 md:pb-8 md:[direction:ltr]">
            {section.heading && (
              <h2 data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-3xl md:text-[41px] leading-tight mb-4 text-[var(--pc-text)]">
                {section.heading}
              </h2>
            )}
            {body && <p data-editor-field={isPreview ? "body" : undefined} className="text-[17px] mb-7 text-[var(--pc-text)]">{String(body)}</p>}
            {ctaLabel && (
              <Link
                href={String(ctaLink).startsWith("http") ? ctaLink : getStoreLink(ctaLink)}
                data-pc-button
                className="inline-flex items-center justify-center min-h-[48px] px-8 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[999px] text-[12px] font-bold uppercase tracking-[0.16em] hover:opacity-85 transition-opacity"
              >
                <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
              </Link>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1400px] px-6 py-16 md:py-24">
      <div
        className={cn(
          "grid items-center gap-12 md:grid-cols-2 lg:gap-20",
          !isLeftImage && "md:[direction:rtl]"
        )}
      >
        <div className="aspect-[4/5] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] md:[direction:ltr]">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={section.image_alt || ""}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)] text-[var(--pc-muted)]">
              <span className="text-sm uppercase tracking-widest">Image</span>
            </div>
          )}
        </div>

        <div className="md:[direction:ltr]">
          {section.heading && (
            <h2 data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-2xl font-black uppercase tracking-tight md:text-3xl text-[var(--pc-text)]">
              {section.heading}
            </h2>
          )}
          {(body || section.content_doc) && (
            <div className="mt-6">
              <RichText doc={section.content_doc} fallbackText={String(body)} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function FAQSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  return (
    <section className="mx-auto max-w-3xl px-6 py-16 md:py-24">
      {section.heading && (
        <h2 data-editor-field={isPreview ? "heading" : undefined} className="pc-heading mb-12 text-center text-2xl font-black uppercase tracking-tight md:text-3xl text-[var(--pc-text)]">
          {section.heading}
        </h2>
      )}
      <div data-editor-repeater={isPreview ? "items" : undefined} className="space-y-0 divide-y divide-[var(--pc-border)]">
        {(section.items || []).map((item: any, index: number) => (
          <FAQItem key={index} index={index} question={item.question} answer={item.answer} isPreview={isPreview} />
        ))}
      </div>
    </section>
  );
}

function FAQItem({ index, question, answer, isPreview }: { index: number; question: string; answer: string; isPreview: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div data-editor-block={isPreview ? String(index) : undefined} className="py-6">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between text-left group"
      >
        <span data-editor-field={isPreview ? "question" : undefined} className="text-[14px] font-bold uppercase tracking-tight text-[var(--pc-text)] pr-8 group-hover:text-[var(--pc-muted)] transition-colors">
          {question}
        </span>
        <ChevronDown
          className={cn(
            "h-5 w-5 shrink-0 text-[var(--pc-muted)] transition-transform duration-300",
            open && "rotate-180"
          )}
        />
      </button>
      <div
        className={cn(
          "overflow-hidden transition-all duration-300 ease-out",
          open ? "mt-4 max-h-96 opacity-100" : "max-h-0 opacity-0"
        )}
      >
        <p data-editor-field={isPreview ? "answer" : undefined} className="text-[14px] leading-[1.8] text-[var(--pc-muted)]">{answer}</p>
      </div>
    </div>
  );
}

export function ContactSection({ section }: { section: PageSection & Record<string, any> }) {
  const ctx = useStorefrontOptional();
  const [senderName, setSenderName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [senderMessage, setSenderMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const ui = useUIStrings();
  const [needQuestion, setNeedQuestion] = useState<{ label: string; options: string[] } | null>(null);
  const [need, setNeed] = useState("");
  const needStoreId = ctx?.store?.id;

  useEffect(() => {
    if (!needStoreId) return;
    let cancelled = false;
    fetch(`/api/storefront/contact?storeId=${encodeURIComponent(needStoreId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.need?.options?.length) setNeedQuestion(json.need);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [needStoreId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setSubmitError(null);
    try {
      const storeId = ctx?.store?.id;
      const subdomain = ctx?.store?.subdomain;
      if (storeId || subdomain) {
        const res = await fetch("/api/storefront/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storeId,
            subdomain,
            name: senderName,
            email: senderEmail,
            message: senderMessage,
            need: need || undefined,
            website: honeypot,
          }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || "Failed to send message");
        }
      }
      setSent(true);
      setSenderName("");
      setSenderEmail("");
      setSenderMessage("");
      setNeed("");
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  }

  return (
    <section id={section.id || "contact"} className="mx-auto max-w-5xl px-6 py-16 md:py-24">
      <div className="grid gap-16 md:grid-cols-2">
        <div>
          {section.form_heading && (
            <h2 className="pc-heading text-2xl font-black uppercase tracking-tight md:text-3xl text-[var(--pc-text)]">
              {section.form_heading}
            </h2>
          )}
          {/* Optional intro text (opt-in; sections without it render as before). */}
          {typeof section.intro === "string" && section.intro.trim() && (
            <p className="mt-6 whitespace-pre-line text-[14px] leading-[1.8] text-[var(--pc-muted)]">
              {section.intro}
            </p>
          )}
          <div className="mt-8 space-y-6">
            {section.email && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)] mb-2">
                  Email
                </p>
                <a
                  href={`mailto:${section.email}`}
                  className="text-[14px] font-medium text-[var(--pc-text)] hover:text-[var(--pc-muted)] transition-colors"
                >
                  {section.email}
                </a>
              </div>
            )}
            {section.phone && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)] mb-2">
                  Phone
                </p>
                <a
                  href={`tel:${section.phone}`}
                  className="text-[14px] font-medium text-[var(--pc-text)] hover:text-[var(--pc-muted)] transition-colors"
                >
                  {section.phone}
                </a>
              </div>
            )}
            {section.address && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)] mb-2">
                  Address
                </p>
                <p className="text-[14px] leading-relaxed text-[var(--pc-muted)]">
                  {section.address}
                </p>
              </div>
            )}
          </div>
        </div>

        <div>
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="contact-website">Website</label>
              <input
                id="contact-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)] block mb-2">
                Name
              </label>
              <input
                type="text"
                required
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="w-full border-b border-[var(--pc-border)] bg-transparent py-3 text-[14px] text-[var(--pc-text)] focus:border-[var(--pc-text)] focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)] block mb-2">
                Email
              </label>
              <input
                type="email"
                required
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                className="w-full border-b border-[var(--pc-border)] bg-transparent py-3 text-[14px] text-[var(--pc-text)] focus:border-[var(--pc-text)] focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)] block mb-2">
                Message
              </label>
              <textarea
                required
                rows={4}
                value={senderMessage}
                onChange={(e) => setSenderMessage(e.target.value)}
                className="w-full border-b border-[var(--pc-border)] bg-transparent py-3 text-[14px] text-[var(--pc-text)] focus:border-[var(--pc-text)] focus:outline-none transition-colors resize-none"
              />
            </div>
            {submitError && (
              <p role="alert" className="text-xs font-medium text-[var(--pc-text)]">
                {submitError}
              </p>
            )}
            <button
              type="submit"
              disabled={sending}
              className="w-full bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] py-4 text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {sent ? "✓ Sent" : sending ? "Sending..." : section.submit_label || "Send"}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

export function CTABannerSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const getStoreLink = useStoreLink();
  const bgColor = section.cta_background_color || "var(--pc-accent)";
  const fgColor = section.cta_background_color ? "var(--pc-bg)" : "var(--pc-accent-text)";
  const href = section.cta_button_url
    ? section.cta_button_url.startsWith("http")
      ? section.cta_button_url
      : getStoreLink(section.cta_button_url)
    : undefined;

  return (
    <section
      className="px-6 py-20 md:py-28 text-center"
      style={{ backgroundColor: bgColor, color: fgColor }}
    >
      <div className="mx-auto max-w-2xl">
        {section.cta_heading && (
          <h2 data-editor-field={isPreview ? "cta_heading" : undefined} className="pc-heading text-2xl font-black uppercase tracking-tight md:text-4xl">
            {section.cta_heading}
          </h2>
        )}
        {section.cta_description && (
          <p data-editor-field={isPreview ? "cta_description" : undefined} className="mt-4 text-[14px] leading-relaxed opacity-80">
            {section.cta_description}
          </p>
        )}
        {section.cta_button_text && href && (
          <Link
            href={href}
            className="mt-8 inline-flex min-h-[44px] items-center border-2 border-current px-8 py-3 text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-80"
          >
            <span data-editor-field={isPreview ? "cta_button_text" : undefined}>{section.cta_button_text}</span>
          </Link>
        )}
      </div>
    </section>
  );
}

export function TestimonialsSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const repeaterKey = Array.isArray(section.testimonials) ? "testimonials" : "items";
  const list = section.testimonials || section.items || [];
  if (list.length === 0) {
    if (!isPreview) return null;
    return (
      <section className="px-4 md:px-8 lg:px-12 py-12 md:py-16 bg-[var(--pc-bg)]">
        <div className="mx-auto max-w-[1600px] text-center">
          {section.heading && (
            <h2
              data-editor-field="heading"
              className="pc-heading mb-6 text-2xl md:text-3xl text-[var(--pc-text)]"
            >
              {section.heading}
            </h2>
          )}
          <div className="mx-auto max-w-xl rounded-[var(--pc-radius)] border border-dashed border-[var(--pc-border)] bg-[var(--pc-surface)] px-6 py-10 text-center">
            <MessageSquareQuote className="mx-auto mb-3 h-6 w-6 text-[var(--pc-muted)]" aria-hidden="true" />
            <p className="text-sm font-medium text-[var(--pc-text)]">
              Add customer quotes to show them here
            </p>
            <p className="mt-1 text-xs text-[var(--pc-muted)]">
              This part hides automatically on your live store until you add quotes.
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (section.variant === "quotes") {
    return (
      <section className="px-4 md:px-8 lg:px-12 py-14 md:py-20 bg-[var(--pc-bg)]">
        <div className="mx-auto max-w-[1600px] text-center">
          {section.heading && (
            <h2 data-editor-field={isPreview ? "heading" : undefined} className="pc-heading mb-10 text-3xl md:text-4xl text-[var(--pc-text)]">{section.heading}</h2>
          )}
          <div data-editor-repeater={isPreview ? repeaterKey : undefined} className={cn("grid gap-10 mx-auto", list.length >= 3 ? "md:grid-cols-3" : list.length === 2 ? "md:grid-cols-2 max-w-4xl" : "max-w-xl")}>
            {list.map((t: any, index: number) => (
              <figure key={index} data-editor-block={isPreview ? String(index) : undefined}>
                <blockquote data-editor-field={isPreview ? "quote" : undefined} className="pc-heading text-xl italic leading-relaxed text-[var(--pc-text)]">
                  &ldquo;{t.quote}&rdquo;
                </blockquote>
                <figcaption className="mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--pc-muted)]">
                  <span data-editor-field={isPreview ? "name" : undefined}>{t.name}</span>
                  {t.role ? <> · <span data-editor-field={isPreview ? "role" : undefined}>{t.role}</span></> : ""}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[var(--pc-surface)] px-6 py-16 md:py-24">
      <div className="mx-auto max-w-5xl">
        {section.heading && (
          <h2 data-editor-field={isPreview ? "heading" : undefined} className="pc-heading mb-16 text-center text-2xl font-black uppercase tracking-tight md:text-3xl text-[var(--pc-text)]">
            {section.heading}
          </h2>
        )}
        <div data-editor-repeater={isPreview ? repeaterKey : undefined} className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {list.map((t: any, index: number) => (
            <div
              key={index}
              data-editor-block={isPreview ? String(index) : undefined}
              className="rounded-[var(--pc-radius)] bg-[var(--pc-bg)] border border-[var(--pc-border)] p-8 shadow-sm transition-shadow hover:shadow-md"
            >
              <p data-editor-field={isPreview ? "quote" : undefined} className="text-[14px] italic leading-[1.8] text-[var(--pc-muted)]">
                &ldquo;{t.quote}&rdquo;
              </p>
              <div className="mt-6 flex items-center gap-3">
                {t.avatar_url ? (
                  <img
                    src={t.avatar_url}
                    alt={t.name || ""}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--pc-surface)] text-[12px] font-bold text-[var(--pc-muted)]">
                    {(t.name || "")
                      .split(" ")
                      .map((n: string) => n[0])
                      .join("")
                      .toUpperCase()}
                  </div>
                )}
                <div>
                  <p data-editor-field={isPreview ? "name" : undefined} className="text-[12px] font-bold text-[var(--pc-text)]">{t.name}</p>
                  {t.role && <p data-editor-field={isPreview ? "role" : undefined} className="text-[11px] text-[var(--pc-muted)]">{t.role}</p>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function SpacerSection({ section }: { section: PageSection & Record<string, any> }) {
  return <div style={{ height: `${section.height || 64}px` }} />;
}

export function AnnouncementBarSection({ section }: { section: Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const storeLink = useStoreLink();
  if (!section || section.enabled === false) return null;

  const text = String(section.text ?? section.title ?? "").trim();
  if (!text) return null;

  const linkLabel = String(section.linkLabel ?? section.ctaLabel ?? "").trim();
  const linkUrl = String(section.linkUrl ?? section.ctaUrl ?? "").trim();
  const isInternal = linkUrl.startsWith("/") && !linkUrl.startsWith("//");
  const isExternal = /^https?:\/\//i.test(linkUrl);
  const hasValidLink = isInternal || isExternal;

  const style: React.CSSProperties = {
    backgroundColor: section.backgroundColor || "var(--pc-accent)",
    color: section.textColor || "var(--pc-accent-text)",
  };

  if (section.marquee === true) {
    const items = [linkLabel ? `${text} · ${linkLabel}` : text, String(section.marqueeSecondText ?? "").trim()].filter(Boolean);
    const track = (hidden: boolean) => (
      <div className="pc-marquee-group" aria-hidden={hidden || undefined}>
        {items.map((item, i) => (
          <span key={i} className="pc-marquee-item">{item}</span>
        ))}
      </div>
    );
    const marquee = (
      <div className="pc-marquee" data-pc-marquee="true">
        <div className="pc-marquee-track">
          {track(false)}
          {track(true)}
          {track(true)}
        </div>
      </div>
    );
    return (
      <div
        data-pc-announcement-bar="true"
        className="w-full py-2.5 text-[12px] font-medium overflow-hidden"
        style={style}
      >
        {hasValidLink ? (
          isInternal ? (
            <Link href={storeLink(linkUrl)} className="block hover:opacity-90">{marquee}</Link>
          ) : (
            <a href={linkUrl} target="_blank" rel="noopener noreferrer" className="block hover:opacity-90">{marquee}</a>
          )
        ) : (
          marquee
        )}
      </div>
    );
  }

  const inner = (
    <span className="inline-block max-w-full whitespace-normal break-words leading-snug align-bottom">
      <span data-editor-field={isPreview ? "text" : undefined}>{text}</span>
      {linkLabel ? (
        <>
          <span className="mx-1.5 opacity-60">·</span>
          <span data-editor-field={isPreview ? "linkLabel" : undefined} className="underline underline-offset-2">{linkLabel}</span>
        </>
      ) : null}
    </span>
  );

  if (hasValidLink) {
    if (isInternal) {
      return (
        <div
          data-pc-announcement-bar="true"
          className="w-full py-2.5 px-4 text-center text-[11px] font-bold uppercase tracking-[0.2em]"
          style={style}
        >
          <Link href={storeLink(linkUrl)} className="inline-flex min-h-[44px] w-full items-center justify-center whitespace-normal break-words hover:opacity-90">
            {inner}
          </Link>
        </div>
      );
    }
    return (
      <div
        data-pc-announcement-bar="true"
        className="w-full py-2.5 px-4 text-center text-[11px] font-bold uppercase tracking-[0.2em]"
        style={style}
      >
        <a
          href={linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] w-full items-center justify-center whitespace-normal break-words hover:opacity-90"
        >
          {inner}
        </a>
      </div>
    );
  }

  return (
    <div
      data-pc-announcement-bar="true"
      className="w-full py-2.5 px-4 text-center text-[11px] font-bold uppercase tracking-[0.2em] truncate"
      style={style}
    >
      {inner}
    </div>
  );
}

export function ServiceFeaturesSection({ section }: { section: Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const items = Array.isArray(section.items) ? section.items : [];
  if (items.length === 0) return null;

  if (section.style === "strip") {
    const sep = typeof section.separator === "string" && section.separator ? section.separator : "/";
    return (
      <section
        className="w-full py-3.5 border-y border-[var(--pc-border)]"
        style={{
          backgroundColor: section.stripBgColor || "var(--pc-surface)",
          ...(section.stripTextColor ? { color: section.stripTextColor } : {}),
        }}
      >
        <div data-editor-repeater={isPreview ? "items" : undefined} className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] font-bold uppercase tracking-[0.2em] text-inherit">
          {items.map((item: any, idx: number) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="opacity-45">{sep}</span>}
              <span data-editor-block={isPreview ? String(idx) : undefined} data-editor-field={isPreview ? "title" : undefined}>{item.title}</span>
            </React.Fragment>
          ))}
        </div>
      </section>
    );
  }

  if (section.style === "columns") {
    return (
      <section className="w-full bg-[var(--pc-bg)] px-4 md:px-8 lg:px-12">
        <div data-editor-repeater={isPreview ? "items" : undefined} className="max-w-[1600px] mx-auto grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-6 py-8 border-y border-[var(--pc-border)]">
          {items.map((item: any, idx: number) => (
            <div key={idx} data-editor-block={isPreview ? String(idx) : undefined} className="md:px-8 space-y-1">
              <h3 data-editor-field={isPreview ? "title" : undefined} className="text-sm font-semibold text-[var(--pc-text)]">{item.title}</h3>
              {item.subtitle && <p data-editor-field={isPreview ? "subtitle" : undefined} className="text-xs text-[var(--pc-muted)]">{item.subtitle}</p>}
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="w-full py-12 md:py-16 border-y border-[var(--pc-border)] bg-[var(--pc-bg)]">
      <div data-editor-repeater={isPreview ? "items" : undefined} className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
        {items.map((item: any, idx: number) => (
          <div key={idx} data-editor-block={isPreview ? String(idx) : undefined} className="space-y-2">
            {item.icon && (
              <img src={item.icon} alt="" className="w-6 h-6 mx-auto object-contain" />
            )}
            <h3 data-editor-field={isPreview ? "title" : undefined} className="pc-heading text-xs font-bold uppercase tracking-widest text-[var(--pc-text)]">
              {item.title}
            </h3>
            {item.subtitle && (
              <p data-editor-field={isPreview ? "subtitle" : undefined} className="text-xs text-[var(--pc-muted)]">{item.subtitle}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function PromotionalBannerSection({ section }: { section: Record<string, any> }) {
  const ctx = useStorefrontOptional();
  const isPreview = Boolean(ctx?.isPreview);
  const getStoreLink = useStoreLink();
  const isSiteMode = ctx?.isSiteMode ?? isSiteModeStore(ctx?.store);
  const title = section.title ?? section.heading ?? "";
  const subtitle = section.subtitle ?? section.description ?? "";
  const imageUrl = section.imageUrl ?? section.image ?? "";
  const ctaLabel = section.ctaLabel ?? section.buttonLabel ?? "";
  const titleFieldKey = section.title !== undefined && section.heading === undefined ? "title" : "heading";
  const subtitleFieldKey = section.subtitle !== undefined && section.description === undefined ? "subtitle" : "description";
  const ctaFieldKey = section.ctaLabel !== undefined && section.buttonLabel === undefined ? "ctaLabel" : "buttonLabel";
  const rawUrl = section.ctaUrl ?? section.buttonLink ?? "/collections/all";
  const showCta = Boolean(ctaLabel) && !(isSiteMode && isCommerceHref(rawUrl));
  const href = rawUrl.startsWith("http") ? rawUrl : getStoreLink(rawUrl);
  const imageLeft = section.imageSide === "left";
  const contained = section.variant === "contained";
  // Tracks follow visual order: image first when it sits on the left.
  const widthKey = section.imageWidth === "narrow" ? "narrow" : section.imageWidth === "wide" ? "wide" : "half";
  const cols = {
    narrow: imageLeft ? "md:grid-cols-[1fr_2fr]" : "md:grid-cols-[2fr_1fr]",
    wide: imageLeft ? "md:grid-cols-[3fr_2fr]" : "md:grid-cols-[2fr_3fr]",
    half: "md:grid-cols-2",
  }[widthKey];

  const panel = (
    <div
      className="max-w-[1600px] mx-auto grid grid-cols-1 items-stretch"
      data-pc-banner={contained ? "contained" : "full"}
    >
      <div className={cn("grid grid-cols-1", cols, !contained && "items-center")}>
        <div
          className={cn(
            "px-6 py-14 md:px-12 lg:px-16 md:py-20 space-y-5 self-center",
            imageLeft && "md:order-2"
          )}
        >
          {title && (
            <h2
              data-editor-field={isPreview ? titleFieldKey : undefined}
              className="pc-heading text-3xl md:text-4xl font-bold tracking-tight text-[var(--pc-text)]"
            >
              {title}
            </h2>
          )}
          {subtitle && (
            <p
              data-editor-field={isPreview ? subtitleFieldKey : undefined}
              className="text-sm md:text-base text-[var(--pc-muted)] leading-relaxed max-w-md"
            >
              {subtitle}
            </p>
          )}
          {showCta && (
            <div>
              <Link
                href={href}
                className="pc-btn inline-flex min-h-[44px] items-center px-7 py-3.5 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-[0.2em] hover:opacity-85 transition-opacity"
              >
                <span data-editor-field={isPreview ? ctaFieldKey : undefined}>{ctaLabel}</span>
              </Link>
            </div>
          )}
        </div>
        <div
          className={cn(
            "relative aspect-[4/3] md:aspect-auto md:min-h-[300px] bg-[var(--pc-bg)] overflow-hidden",
            imageLeft && "md:order-1"
          )}
        >
          {imageUrl ? (
            <img src={imageUrl} alt={title} className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_6%,transparent)]" />
          )}
        </div>
      </div>
    </div>
  );

  if (contained) {
    return (
      <section className="w-full">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 my-10 md:my-12">
          <div style={{ backgroundColor: section.panelColor || "var(--pc-surface)" }}>{panel}</div>
        </div>
      </section>
    );
  }

  return (
    <section
      className="w-full border-y border-[var(--pc-border)]"
      style={{ backgroundColor: section.panelColor || "var(--pc-surface)" }}
    >
      {panel}
    </section>
  );
}

export function LogoCloudSection({ section }: { section: Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const logos = Array.isArray(section.logos) ? section.logos : [];
  if (logos.length === 0) {
    if (!isPreview) return null;
    return (
      <section className="w-full py-10 md:py-14 bg-[var(--pc-bg)]">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 text-center">
          {section.heading && (
            <p
              data-editor-field="heading"
              className="text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--pc-muted)] mb-5"
            >
              {section.heading}
            </p>
          )}
          <div className="mx-auto max-w-xl rounded-[var(--pc-radius)] border border-dashed border-[var(--pc-border)] bg-[var(--pc-surface)] px-6 py-8 text-center">
            <Award className="mx-auto mb-2.5 h-6 w-6 text-[var(--pc-muted)]" aria-hidden="true" />
            <p className="text-sm font-medium text-[var(--pc-text)]">
              Add press or brand names to show them here
            </p>
            <p className="mt-1 text-xs text-[var(--pc-muted)]">
              This part hides automatically on your live store until you add names or logos.
            </p>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="w-full py-12 md:py-16 bg-[var(--pc-bg)]">
      <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 text-center">
        {section.heading && (
          <p
            data-editor-field={isPreview ? "heading" : undefined}
            className="text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--pc-muted)] mb-8"
          >
            {section.heading}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-8 md:gap-14">
          {logos.map((logo: any, idx: number) =>
            logo.image ? (
              <img key={idx} src={logo.image} alt={logo.name || ""} className="h-6 object-contain" />
            ) : (
              <span
                key={idx}
                className="pc-heading text-sm font-black uppercase tracking-[0.25em] text-[var(--pc-muted)]"
              >
                {logo.name}
              </span>
            )
          )}
        </div>
      </div>
    </section>
  );
}

/** Owner preview only: a tile with no photo shows a short hint. Live stores never reach this. */
function PromoTileHint({ isPreview }: { isPreview: boolean }) {
  if (!isPreview) return null;
  return (
    <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-xs text-[var(--pc-muted)]">
      <ImagePlus className="h-5 w-5" aria-hidden="true" />
      Add a photo to show this tile on your live store
    </span>
  );
}

export function PromoTilesSection({ section }: { section: Record<string, any> }) {
  const ctx = useStorefrontOptional();
  const isPreview = Boolean(ctx?.isPreview);
  const getStoreLink = useStoreLink();
  const isSiteMode = ctx?.isSiteMode ?? isSiteModeStore(ctx?.store);
  const rawTiles = Array.isArray(section.tiles) ? section.tiles : [];
  const tiles = liveCollectionTiles(rawTiles, Boolean(ctx?.isPreview));
  if (tiles.length === 0) return null;
  if (section.variant === "caption-below") {
    return (
      <section className="w-full py-6 md:py-8 bg-[var(--pc-bg)]">
        <div className="max-w-[1440px] mx-auto px-5 md:px-[54px]">
          {section.heading && (
            <h2 data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-3xl md:text-4xl mb-4 text-[var(--pc-text)]">{section.heading}</h2>
          )}
          <div data-editor-repeater={isPreview ? "tiles" : undefined} className="grid grid-cols-2 md:grid-cols-4 gap-5">
          {tiles.map((tile: any, idx: number) => {
            const rawLink = tile.buttonLink || "/collections/all";
            const linkable = !(isSiteMode && isCommerceHref(rawLink));
            const href = rawLink.startsWith("http") ? rawLink : getStoreLink(rawLink);
            const body = (
              <>
                <div className="relative aspect-[318/172] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)]">{!tile.image && <PromoTileHint isPreview={isPreview} />}
                  {tile.image && (
                    <img src={tile.image} alt={tile.title || ""} className="w-full h-full object-cover" />
                  )}
                </div>
                {tile.title && (
                  <span data-editor-field={isPreview ? "title" : undefined} className="block mt-2 py-2 text-[17px] text-[var(--pc-text)]">{tile.title}</span>
                )}
              </>
            );
            return linkable ? (
              <Link key={idx} data-editor-block={isPreview ? String(idx) : undefined} href={href} className="block">{body}</Link>
            ) : (
              <div key={idx} data-editor-block={isPreview ? String(idx) : undefined}>{body}</div>
            );
          })}
          </div>
        </div>
      </section>
    );
  }
  if (section.variant === "caption-card") {
    return (
      <section className="w-full py-8 md:py-12 bg-[var(--pc-bg)]">
        <div data-editor-repeater={isPreview ? "tiles" : undefined} className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          {tiles.map((tile: any, idx: number) => {
            const rawLink = tile.buttonLink || "/collections/all";
            const linkable = !(isSiteMode && isCommerceHref(rawLink));
            const href = rawLink.startsWith("http") ? rawLink : getStoreLink(rawLink);
            const body = (
              <>
                {tile.image ? (
                  <img src={tile.image} alt={tile.title || ""} className="absolute inset-0 w-full h-full object-cover" />
                ) : (
                  <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--pc-text)_8%,var(--pc-surface))]"><PromoTileHint isPreview={isPreview} /></div>
                )}
                <div className="relative z-10 m-4 w-[calc(100%-2rem)] rounded-[calc(var(--pc-radius)*0.75)] bg-[var(--pc-bg)] px-5 py-4">
                  {tile.eyebrow && (
                    <p data-editor-field={isPreview ? "eyebrow" : undefined} className="text-[10px] uppercase tracking-[0.2em] text-[var(--pc-muted)]">{tile.eyebrow}</p>
                  )}
                  {tile.title && <h3 data-editor-field={isPreview ? "title" : undefined} className="pc-heading text-xl text-[var(--pc-text)]">{tile.title}</h3>}
                  {tile.buttonLabel && (
                    <p data-editor-field={isPreview ? "buttonLabel" : undefined} className="mt-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--pc-text)]">{tile.buttonLabel}</p>
                  )}
                </div>
              </>
            );
            const cls = "relative aspect-[4/3] md:aspect-[3/4] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] flex items-end";
            return linkable ? (
              <Link key={idx} data-editor-block={isPreview ? String(idx) : undefined} href={href} className={cls}>{body}</Link>
            ) : (
              <div key={idx} data-editor-block={isPreview ? String(idx) : undefined} className={cls}>{body}</div>
            );
          })}
        </div>
      </section>
    );
  }
  return (
    <section className="w-full py-12 md:py-20 bg-[var(--pc-bg)]">
      <div data-editor-repeater={isPreview ? "tiles" : undefined} className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 grid grid-cols-1 md:grid-cols-2 gap-6">
        {tiles.map((tile: any, idx: number) => {
          const rawLink = tile.buttonLink || "/collections/all";
          const showButton =
            Boolean(tile.buttonLabel) && !(isSiteMode && isCommerceHref(rawLink));
          return (
            <div
              key={idx}
              data-editor-block={isPreview ? String(idx) : undefined}
              className="relative aspect-[4/3] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] flex items-end p-8"
            >
              {tile.image ? (
                <img src={tile.image} alt={tile.title || ""} className="absolute inset-0 w-full h-full object-cover" />
              ) : (
                <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--pc-text)_8%,var(--pc-surface))]"><PromoTileHint isPreview={isPreview} /></div>
              )}
              <div className="relative z-10 space-y-3">
                {tile.title && (
                  <h3 data-editor-field={isPreview ? "title" : undefined} className="pc-heading text-2xl font-bold text-[var(--pc-text)]">{tile.title}</h3>
                )}
                {showButton && (
                  <Link
                    href={getStoreLink(rawLink)}
                    className="inline-flex min-h-[44px] items-center px-6 py-2.5 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-widest"
                  >
                    <span data-editor-field={isPreview ? "buttonLabel" : undefined}>{tile.buttonLabel}</span>
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function SocialGridSection({ section }: { section: Record<string, any> }) {
  const ctx = useStorefrontOptional();
  const isPreview = Boolean(ctx?.isPreview);
  const images = socialGridImages(
    [
      section.image1,
      section.image2,
      section.image3,
      section.image4,
      section.image5,
      section.image6,
    ],
    Boolean(ctx?.isPreview)
  );
  // Live stores hide the whole section when no photo is left to show.
  if (!ctx?.isPreview && images.length === 0) return null;

  return (
    <section className="w-full py-12 md:py-20 bg-[var(--pc-bg)]">
      <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 text-center">
        {section.heading && (
          <h2
            data-editor-field={isPreview ? "heading" : undefined}
            className={
              section.variant === "editorial"
                ? "pc-heading text-3xl md:text-4xl text-[var(--pc-text)] mb-4"
                : "pc-heading text-xl font-bold uppercase tracking-tight text-[var(--pc-text)] mb-2"
            }
          >
            {section.heading}
          </h2>
        )}
        {section.instagramHandle && (
          <p data-editor-field={isPreview ? "instagramHandle" : undefined} className="text-xs text-[var(--pc-muted)] mb-8">{section.instagramHandle}</p>
        )}
        {images.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {images.map((src: string, idx: number) => (
              <div key={idx} className="aspect-square overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)]">
                <img src={src} alt="" className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
