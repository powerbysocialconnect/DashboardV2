"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import type { SiteWords } from "@/lib/dashboard/siteWords";
import { useMemo, type CSSProperties } from "react";
import type { PageSection } from "@/types/database";
import { renderSanitizedRichTextHtml } from "@/lib/pages/richText";
import { partKind } from "@/lib/pages/ownerPageContent";
import { GalleryBlock } from "@/components/themes/sections/page_blocks/GalleryBlock";
import { readTitle, titleSizeClass } from "@/lib/pages/titlePart";
import { readReviews } from "@/lib/pages/reviewsPart";
import { ReviewStars } from "@/components/themes/sections/page_blocks/ReviewStars";
import { readIconRow } from "@/lib/pages/parts/iconRow";
import { IconRowBlock } from "@/components/themes/sections/page_blocks/IconRowBlock";
import { TextStyleScope } from "@/components/themes/shared/TextStyleScope";
import { tokenStyle } from "@/components/themes/shared/tokens";
import { useThemeColours } from "@/components/dashboard/pages/style/useThemeColours";

type Part = PageSection & Record<string, any>;

function RichHtml({ doc, fallback }: { doc?: Record<string, unknown> | null; fallback?: string }) {
  const html = useMemo(() => {
    if (doc && typeof doc === "object") {
      try {
        return renderSanitizedRichTextHtml(doc);
      } catch {
        return null;
      }
    }
    return null;
  }, [doc]);
  if (html) {
    return (
      <div
        className="space-y-4 text-[15px] leading-[1.8] text-[#3d3733] [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:italic [&_h4]:mt-4 [&_h4]:text-base [&_h4]:font-bold [&_.pxc-label]:block [&_.pxc-label]:text-[11px] [&_.pxc-label]:font-bold [&_.pxc-label]:uppercase [&_.pxc-label]:tracking-[0.22em] [&_h2]:mt-6 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:text-xl [&_h3]:font-bold [&_hr]:my-6 [&_img]:max-w-full [&_img]:rounded-lg [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return fallback ? <p className="whitespace-pre-line text-[15px] leading-[1.8] text-[#3d3733]">{fallback}</p> : null;
}

/** Simple on-brand preview of a page while editing. The store itself restyles it with the theme. */
export function PagePreview({ title, parts, device, storeId }: { title: string; parts: Part[]; device: "desktop" | "phone"; storeId?: string }) {
  const w = useSiteWords();
  // The live store's colours, so brand and text colour picks show here as they do on the store.
  const colours = useThemeColours(storeId ?? "");
  return (
    <div
      style={colours ? tokenStyle(colours) : undefined}
      className={`mx-auto overflow-hidden rounded-xl border border-[#E5E0DA] bg-[var(--pc-bg,#ffffff)] text-[var(--pc-text,#141312)] shadow-[0_2px_8px_rgba(20,19,18,0.03)] ${
        device === "phone" ? "pxc-preview-phone max-w-[390px]" : "max-w-[1000px]"
      }`}
    >
      <div className="space-y-8 px-6 py-10 sm:px-10">
        <h1 className="text-3xl font-semibold tracking-tight">{title || "Untitled page"}</h1>
        {parts.length === 0 && <p className="text-[#6B625D]">Nothing here yet.</p>}
        {parts.map((p) => (
          <TextStyleScope key={p.id} section={p}>
            {previewPart(p, device, w)}
          </TextStyleScope>
        ))}
      </div>
    </div>
  );
}

/** One part in the preview. Wrapped in TextStyleScope so picked fonts show here too. */
function previewPart(p: Part, device: "desktop" | "phone", w: SiteWords) {
  const kind = partKind(p);
  if (kind === "text") return <RichHtml key={p.id} doc={p.content_doc} fallback={p.content} />;
  if (kind === "title") {
    const t = readTitle(p);
    if (!t.text && !t.label && !t.subtitle) return null;
    const Heading = t.level;
    return (
      <div key={p.id} className={t.align === "center" ? "text-center" : ""}>
        {t.label && <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-[#6B625D]">{t.label}</p>}
        {t.text && <Heading className={`font-black uppercase tracking-tight text-[#141312] ${titleSizeClass(t.size)}`}>{t.text}</Heading>}
        {t.subtitle && <p className="mt-4 text-[16px] leading-[1.7] text-[#6B625D]">{t.subtitle}</p>}
      </div>
    );
  }
  if (kind === "image") {
    const right = p.image_position === "right";
    return (
      <div key={p.id} className={`flex flex-col gap-6 ${device === "phone" ? "" : right ? "sm:flex-row-reverse" : "sm:flex-row"} sm:items-center`}>
        {p.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image_url} alt={p.image_alt || ""} className="w-full rounded-lg object-cover sm:w-1/2" />
        ) : (
          <div className="flex aspect-[4/3] w-full items-center justify-center rounded-lg bg-[#F5F3F1] text-sm text-[#756D67] sm:w-1/2">No picture yet</div>
        )}
        <div className="min-w-0 flex-1 space-y-3">
          {p.heading && <h2 className="text-2xl font-bold">{p.heading}</h2>}
          {p.content && <p className="whitespace-pre-line leading-7 text-[#3d3733]">{p.content}</p>}
          {p.ctaLabel && <span className="inline-block rounded-lg bg-[#141312] px-5 py-3 font-semibold text-white">{p.ctaLabel}</span>}
        </div>
      </div>
    );
  }
  if (kind === "button") {
    if (!p.cta_heading && !p.cta_description && !p.cta_button_text) return null;
    return (
      <div key={p.id} className="space-y-3 rounded-xl bg-[#141312] px-6 py-10 text-center text-white">
        {p.cta_heading && <h2 className="text-2xl font-bold">{p.cta_heading}</h2>}
        {p.cta_description && <p className="text-white/80">{p.cta_description}</p>}
        {p.cta_button_text && <span className="inline-block rounded-lg bg-white px-5 py-3 font-semibold text-[#141312]">{p.cta_button_text}</span>}
      </div>
    );
  }
  if (kind === "reviews") {
    const r = readReviews(p);
    if (r.items.length === 0) {
      return (
        <p key={p.id} className="rounded-lg border border-dashed border-[#B8AEA7] p-4 text-sm text-[#6B625D]">
          Reviews: add a customer quote to show it here. This part stays hidden on your {w.site} until you do.
        </p>
      );
    }
    return (
      <div key={p.id} className="space-y-4">
        {r.heading && <h2 className="text-2xl font-bold">{r.heading}</h2>}
        <div className={`grid gap-4 ${device === "phone" ? "" : "sm:grid-cols-2"}`}>
          {r.items.map((it, i) => (
            <figure key={i} className="rounded-xl border border-[#E5E0DA] bg-white p-5">
              {it.stars > 0 && <ReviewStars stars={it.stars} className="mb-3" />}
              <blockquote className="text-[15px] leading-[1.7] text-[#3d3733]">&ldquo;{it.quote}&rdquo;</blockquote>
              {(it.name || it.role) && (
                <figcaption className="mt-4 text-sm">
                  {it.name && <span className="font-semibold">{it.name}</span>}
                  {it.name && it.role ? ", " : ""}
                  {it.role && <span className="text-[#6B625D]">{it.role}</span>}
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      </div>
    );
  }
  if (kind === "icon_row") {
    const visible = readIconRow(p).filter((item) => item.title || item.text);
    if (visible.length === 0) {
      return (
        <p key={p.id} className="rounded-lg border border-dashed border-[#E5E0DA] bg-[#FAFAFA] p-4 text-sm text-[#6B625D]">
          Add 2 to 4 icons with a short title and a line of text.
        </p>
      );
    }
    return (
      <div
        key={p.id}
        style={
          {
            "--pc-bg": "#ffffff",
            "--pc-text": "#141312",
            "--pc-muted": "#6B625D",
            "--pc-accent": "#141312",
            "--pc-accent-text": "#ffffff",
          } as CSSProperties
        }
      >
        <IconRowBlock section={p} />
      </div>
    );
  }
  if (kind === "gallery") {
    const hasPhoto = Array.isArray(p.photos) && p.photos.some((ph: any) => ph && typeof ph.url === "string" && ph.url.trim());
    if (!hasPhoto) {
      return (
        <div key={p.id} className="rounded-xl border border-dashed border-[#E5E0DA] bg-[#FAFAFA] px-6 py-10 text-center text-sm text-[#6B625D]">
          Add photos to see your gallery here.
        </div>
      );
    }
    return <GalleryBlock key={p.id} section={p} />;
  }
  if (kind === "space") return <div key={p.id} style={{ height: p.height ?? 48 }} aria-hidden="true" />;
  return (
    <p key={p.id} className="rounded-lg bg-[#F5F3F1] p-4 text-sm text-[#6B625D]">
      A special part from your theme shows here on your {w.site}.
    </p>
  );
}
