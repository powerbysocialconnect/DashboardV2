"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Heading,
  ImageIcon,
  Loader2,
  Minus,
  MousePointerClick,
  MoveVertical,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import type { PageSection } from "@/types/database";
import { RichTextEditor } from "@/components/admin/pages/RichTextEditor";
import { newPart, partKind, type OwnerPartKind } from "@/lib/pages/ownerPageContent";
import { ui } from "@/components/dashboard/dashboard-shell";
import { LinkPicker } from "@/components/theme-editor/LinkPicker";
import {
  readTitle,
  TITLE_MAX_CHARS,
  TITLE_SIZE_LABELS,
  TITLE_SIZES,
  titleSizeClass,
  type TitleAlign,
  type TitleLevel,
  type TitleSize,
} from "@/lib/pages/titlePart";

type Part = PageSection & Record<string, any>;

export interface PageChoice {
  slug: string;
  title: string;
}

const KIND_META: Record<OwnerPartKind | "other", { name: string; hint: string }> = {
  title: { name: "Title", hint: "A big title for the top of a page or a section." },
  text: { name: "Text", hint: "Headings, paragraphs, lists, links and pictures." },
  image: { name: "Picture and text", hint: "A picture next to a short text, with an optional button." },
  button: { name: "Button", hint: "A short message with one big button." },
  space: { name: "Space", hint: "Empty room between two parts." },
  other: { name: "Special part", hint: "Made by your theme. You can move or remove it here." },
};

const DIVIDER_DOC = { type: "doc", content: [{ type: "horizontalRule" }, { type: "paragraph" }] };

function KindIcon({ kind }: { kind: OwnerPartKind | "other" }) {
  const cls = "h-4 w-4";
  if (kind === "text") return <Type className={cls} />;
  if (kind === "image") return <ImageIcon className={cls} />;
  if (kind === "button") return <MousePointerClick className={cls} />;
  if (kind === "space") return <MoveVertical className={cls} />;
  if (kind === "title") return <Heading className={cls} />;
  return <Minus className={cls} />;
}

/** A row of plain-word choices. Shown as pressed buttons, so keyboard and screen readers work. */
function ChoiceRow<T extends string>({
  legend,
  value,
  options,
  onPick,
}: {
  legend: string;
  value: T;
  options: { value: T; label: string }[];
  onPick: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className={ui.label}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onPick(o.value)}
            className={`${ui.button} min-h-10 ${value === o.value ? "!border-[#141312] !bg-[#141312] !text-white" : ""}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function TitleBody({ part, onChange }: { part: Part; onChange: (p: Part) => void }) {
  const pid = part.id;
  const t = readTitle(part);
  const set = (patch: Partial<Part>) => onChange({ ...part, ...patch });
  return (
    <div className="space-y-5">
      <Field label="Title" htmlFor={`${pid}-tt`} hint={`Up to ${TITLE_MAX_CHARS} characters. Leave it empty to hide the title.`}>
        <input
          id={`${pid}-tt`}
          className={ui.input}
          value={part.title_text || ""}
          maxLength={TITLE_MAX_CHARS}
          placeholder="Your page title"
          onChange={(e) => set({ title_text: e.target.value })}
        />
      </Field>
      <Field label="Small label above (optional)" htmlFor={`${pid}-tl`} hint="For example: a season name or a short tag.">
        <input
          id={`${pid}-tl`}
          className={ui.input}
          value={part.title_label || ""}
          maxLength={TITLE_MAX_CHARS}
          placeholder="Your label"
          onChange={(e) => set({ title_label: e.target.value })}
        />
      </Field>
      <Field label="Second line (optional)" htmlFor={`${pid}-ts`} hint="A softer line under the title.">
        <input
          id={`${pid}-ts`}
          className={ui.input}
          value={part.title_subtitle || ""}
          maxLength={TITLE_MAX_CHARS}
          placeholder="A short line of text"
          onChange={(e) => set({ title_subtitle: e.target.value })}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <ChoiceRow<TitleSize>
          legend="Size"
          value={t.size}
          options={TITLE_SIZES.map((s) => ({ value: s, label: s.toUpperCase() }))}
          onPick={(v) => set({ title_size: v })}
        />
        <ChoiceRow<TitleAlign>
          legend="Alignment"
          value={t.align}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Centre" },
          ]}
          onPick={(v) => set({ title_align: v })}
        />
      </div>
      <ChoiceRow<TitleLevel>
        legend="Google heading level"
        value={t.level}
        options={[
          { value: "h1", label: "Main heading (H1)" },
          { value: "h2", label: "Section heading (H2)" },
        ]}
        onPick={(v) => set({ title_level: v })}
      />
      <p className={ui.muted}>
        Use one main heading (H1) per page. Google reads it as the page&apos;s main topic. Pick H2 for a title further down the page.
      </p>
      <div>
        <span className={ui.label}>Preview</span>
        <div className="overflow-hidden rounded-lg border border-[#E5E0DA] bg-white p-5 sm:p-8">
          <div className={t.align === "center" ? "text-center" : ""}>
            {t.label && <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-[#6B625D]">{t.label}</p>}
            {t.text ? (
              <p className={`font-black uppercase tracking-tight text-[#141312] ${titleSizeClass(t.size)}`}>{t.text}</p>
            ) : (
              <p className="text-sm text-[#756D67]">Your title shows here.</p>
            )}
            {t.subtitle && <p className="mt-4 text-[16px] leading-[1.7] text-[#6B625D]">{t.subtitle}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className={ui.label}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-sm text-[#6B625D]">{hint}</p>}
    </div>
  );
}

function PictureField({ part, onChange }: { part: Part; onChange: (p: Part) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data?.url) throw new Error(data?.error || "The picture did not upload.");
      onChange({ ...part, image_url: data.url, image_alt: part.image_alt || file.name.replace(/\.[a-z0-9]+$/i, "") });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The picture did not upload.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <span className={ui.label}>Picture</span>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-32 items-center justify-center overflow-hidden rounded-lg border border-[#E5E0DA] bg-[#F5F3F1]">
          {part.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={part.image_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-6 w-6 text-[#756D67]" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ui.button} onClick={() => input.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {part.image_url ? "Change picture" : "Add a picture"}
          </button>
          {part.image_url && (
            <button type="button" className={ui.button} onClick={() => onChange({ ...part, image_url: "" })}>
              Remove
            </button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void upload(f);
          }}
        />
      </div>
      {error && <p className={ui.error}>{error}</p>}
    </div>
  );
}

function PartBody({
  part,
  storeId,
  pages,
  onChange,
}: {
  part: Part;
  storeId: string;
  pages: PageChoice[];
  onChange: (p: Part) => void;
}) {
  const kind = partKind(part);
  const pid = part.id;
  if (kind === "title") return <TitleBody part={part} onChange={onChange} />;
  if (kind === "text") {
    return (
      <RichTextEditor
        storeId={storeId}
        storePages={pages}
        valueDoc={part.content_doc as Record<string, unknown> | undefined}
        valueText={part.content}
        enableColumns
        countUploadsTowardsStorage
        placeholder="Start typing. Use the bar above for headings, lists, links and pictures."
        onChange={(doc, plain) => onChange({ ...part, content_doc: doc, content: plain })}
      />
    );
  }
  if (kind === "image") {
    return (
      <div className="space-y-5">
        <PictureField part={part} onChange={onChange} />
        {part.image_url && (
          <Field label="Describe the picture" htmlFor={`${pid}-alt`} hint="Read out loud to people who cannot see it.">
            <input
              id={`${pid}-alt`}
              className={ui.input}
              value={part.image_alt || ""}
              onChange={(e) => onChange({ ...part, image_alt: e.target.value })}
            />
          </Field>
        )}
        <Field label="Heading" htmlFor={`${pid}-h`}>
          <input id={`${pid}-h`} className={ui.input} value={part.heading || ""} onChange={(e) => onChange({ ...part, heading: e.target.value })} />
        </Field>
        <Field label="Text" htmlFor={`${pid}-t`}>
          <textarea
            id={`${pid}-t`}
            rows={4}
            className={`${ui.input} min-h-28`}
            value={part.content || ""}
            onChange={(e) => onChange({ ...part, content: e.target.value })}
          />
        </Field>
        <fieldset>
          <legend className={ui.label}>Which side is the picture on?</legend>
          <div className="flex gap-2">
            {(["left", "right"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={(part.image_position || "left") === side}
                onClick={() => onChange({ ...part, image_position: side })}
                className={`${ui.button} ${(part.image_position || "left") === side ? "!border-[#141312] !bg-[#141312] !text-white" : ""}`}
              >
                {side === "left" ? "Left" : "Right"}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Button words (optional)" htmlFor={`${pid}-bl`}>
            <input
              id={`${pid}-bl`}
              className={ui.input}
              value={part.ctaLabel || ""}
              placeholder="Shop now"
              onChange={(e) => onChange({ ...part, ctaLabel: e.target.value })}
            />
          </Field>
          <Field label="Where the button goes" htmlFor={`${pid}-bu`}>
            <LinkPicker storeId={storeId} value={part.ctaLink || ""} onChange={(v) => onChange({ ...part, ctaLink: String(typeof v === "string" ? v : v.url) })} />
          </Field>
        </div>
      </div>
    );
  }
  if (kind === "button") {
    return (
      <div className="space-y-5">
        <Field label="Heading (optional)" htmlFor={`${pid}-h`}>
          <input id={`${pid}-h`} className={ui.input} value={part.cta_heading || ""} onChange={(e) => onChange({ ...part, cta_heading: e.target.value })} />
        </Field>
        <Field label="Short text (optional)" htmlFor={`${pid}-d`}>
          <input id={`${pid}-d`} className={ui.input} value={part.cta_description || ""} onChange={(e) => onChange({ ...part, cta_description: e.target.value })} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Button words" htmlFor={`${pid}-bl`}>
            <input
              id={`${pid}-bl`}
              className={ui.input}
              value={part.cta_button_text || ""}
              placeholder="Shop now"
              onChange={(e) => onChange({ ...part, cta_button_text: e.target.value })}
            />
          </Field>
          <Field label="Where the button goes" htmlFor={`${pid}-bu`}>
            <LinkPicker storeId={storeId} value={part.cta_button_url || ""} onChange={(v) => onChange({ ...part, cta_button_url: String(typeof v === "string" ? v : v.url) })} />
          </Field>
        </div>
      </div>
    );
  }
  if (kind === "space") {
    return (
      <Field label="How much room?" htmlFor={`${pid}-sp`}>
        <select id={`${pid}-sp`} className={ui.input} value={part.height ?? 48} onChange={(e) => onChange({ ...part, height: Number(e.target.value) })}>
          <option value={24}>A little</option>
          <option value={48}>Medium</option>
          <option value={96}>A lot</option>
        </select>
      </Field>
    );
  }
  return <p className={ui.muted}>This part comes from your theme. You can move it or remove it, but not edit it here.</p>;
}

export function PartsEditor({
  parts,
  onChange,
  storeId,
  pages,
}: {
  parts: Part[];
  onChange: (parts: Part[]) => void;
  storeId: string;
  pages: PageChoice[];
}) {
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= parts.length) return;
    const next = [...parts];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const add = (kind: OwnerPartKind | "divider") => {
    const part: Part =
      kind === "divider"
        ? ({ ...newPart("text"), content_doc: DIVIDER_DOC } as Part)
        : (newPart(kind) as Part);
    onChange([...parts, part]);
  };

  const adders: { kind: OwnerPartKind | "divider"; label: string; icon: React.ReactNode }[] = [
    { kind: "title", label: "Title", icon: <Heading className="h-4 w-4" /> },
    { kind: "text", label: "Text", icon: <Type className="h-4 w-4" /> },
    { kind: "image", label: "Picture and text", icon: <ImageIcon className="h-4 w-4" /> },
    { kind: "button", label: "Button", icon: <MousePointerClick className="h-4 w-4" /> },
    { kind: "divider", label: "Divider line", icon: <Minus className="h-4 w-4" /> },
    { kind: "space", label: "Space", icon: <MoveVertical className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-4">
      {parts.length === 0 && (
        <div className={`${ui.panel} p-8 text-center`}>
          <p className="font-semibold">This page is empty.</p>
          <p className={`mt-1 ${ui.muted}`}>Add your first part below. Most pages start with some text.</p>
        </div>
      )}
      {parts.map((part, i) => {
        const kind = partKind(part);
        const meta = KIND_META[kind];
        return (
          <section key={part.id} className={`${ui.panel} overflow-hidden`} aria-label={`${meta.name}, part ${i + 1}`}>
            <header className="flex items-center justify-between gap-3 border-b border-[#E5E0DA] bg-[#FAFAFA] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-[#6B625D]"><KindIcon kind={kind} /></span>
                <h3 className="truncate text-sm font-semibold">{meta.name}</h3>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" aria-label="Move down" disabled={i === parts.length - 1} onClick={() => move(i, 1)} className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30">
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${meta.name.toLowerCase()}`}
                  onClick={() => onChange(parts.filter((p) => p.id !== part.id))}
                  className="flex h-10 w-10 items-center justify-center rounded-md text-[#A32929] hover:bg-[#FBEAEA]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </header>
            <div className="p-4 sm:p-5">
              <PartBody part={part} storeId={storeId} pages={pages} onChange={(p) => onChange(parts.map((x) => (x.id === part.id ? p : x)))} />
            </div>
          </section>
        );
      })}
      <div className={`${ui.panel} p-4`}>
        <p className="mb-3 text-sm font-semibold">Add to this page</p>
        <div className="flex flex-wrap gap-2">
          {adders.map((a) => (
            <button key={a.kind} type="button" className={ui.button} onClick={() => add(a.kind)}>
              {a.icon}
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
