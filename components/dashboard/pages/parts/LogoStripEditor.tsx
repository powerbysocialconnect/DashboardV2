"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Award, ImageIcon, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { LinkPicker } from "@/components/theme-editor/LinkPicker";
import { ui } from "@/components/dashboard/dashboard-shell";
import {
  filledLogoItems,
  LOGO_STRIP_MAX,
  LOGO_STRIP_MIN,
  readLogoStrip,
  type LogoStripItem,
  type LogoStripLayout,
} from "@/lib/pages/parts/logo_strip";
import { ChoiceRow, Field, PICKED, type PartEditorProps } from "./shared";

function newLogoItem(): LogoStripItem {
  return {
    id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: "",
    image_url: "",
    link: "",
  };
}

function LogoRow({
  item,
  index,
  total,
  pid,
  storeId,
  onUpdate,
  onMove,
  onRemove,
}: {
  item: LogoStripItem;
  index: number;
  total: number;
  pid: string;
  storeId: string;
  onUpdate: (patch: Partial<LogoStripItem>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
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
      onUpdate({
        image_url: data.url,
        name: item.name || file.name.replace(/\.[a-z0-9]+$/i, ""),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The picture did not upload.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#6B625D]">Logo {index + 1}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={`Move logo ${index + 1} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={`Move logo ${index + 1} down`}
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={`Remove logo ${index + 1}`}
            disabled={total <= LOGO_STRIP_MIN}
            onClick={onRemove}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#A32929] hover:bg-[#FBEAEA] disabled:opacity-30"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-14 w-28 items-center justify-center overflow-hidden rounded-md border border-[#E5E0DA] bg-white px-2">
          {item.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.image_url} alt="" className="max-h-10 w-auto object-contain" />
          ) : (
            <ImageIcon className="h-5 w-5 text-[#756D67]" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ui.button} onClick={() => input.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {item.image_url ? "Change picture" : "Add picture"}
          </button>
          {item.image_url && (
            <button type="button" className={ui.button} onClick={() => onUpdate({ image_url: "" })}>
              Remove picture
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

      <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        <Field
          label={item.image_url ? "Logo name (for screen readers)" : "Brand name (if no picture)"}
          htmlFor={`${pid}-logo-name-${index}`}
        >
          <input
            id={`${pid}-logo-name-${index}`}
            className={ui.input}
            maxLength={80}
            value={item.name}
            placeholder="Acme Studio"
            onChange={(e) => onUpdate({ name: e.target.value })}
          />
        </Field>
        <Field label="Link (optional)" htmlFor={`${pid}-logo-link-${index}`}>
          <LinkPicker
            storeId={storeId}
            value={item.link}
            onChange={(v) => onUpdate({ link: String(typeof v === "string" ? v : v.url) })}
          />
        </Field>
      </div>
    </div>
  );
}

export function LogoStripEditor({ part, onChange, storeId }: PartEditorProps) {
  const w = useSiteWords();
  const pid = part.id;
  const data = readLogoStrip(part);
  const logos = data.logos.length >= LOGO_STRIP_MIN ? data.logos : [
    ...data.logos,
    ...Array.from({ length: LOGO_STRIP_MIN - data.logos.length }, () => newLogoItem()),
  ];

  const setLogos = (next: LogoStripItem[]) => onChange({ ...part, logos: next });
  const updateLogo = (idx: number, patch: Partial<LogoStripItem>) =>
    setLogos(logos.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  const moveLogo = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= logos.length) return;
    const next = [...logos];
    [next[idx], next[target]] = [next[target], next[idx]];
    setLogos(next);
  };
  const removeLogo = (idx: number) => {
    if (logos.length <= LOGO_STRIP_MIN) return;
    setLogos(logos.filter((_, i) => i !== idx));
  };
  const addLogo = () => {
    if (logos.length >= LOGO_STRIP_MAX) return;
    setLogos([...logos, newLogoItem()]);
  };

  const filled = filledLogoItems(logos);

  return (
    <div className="space-y-5">
      <Field label="Small label above (optional)" htmlFor={`${pid}-ll`} hint="For example: Selected clients or As seen in.">
        <input
          id={`${pid}-ll`}
          className={ui.input}
          maxLength={120}
          value={data.label}
          placeholder="Selected clients"
          onChange={(e) => onChange({ ...part, logo_label: e.target.value })}
        />
      </Field>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <ChoiceRow<LogoStripLayout>
          legend="Layout"
          value={data.layout}
          options={[
            { value: "row", label: "Row" },
            { value: "scroll", label: "Moving strip" },
          ]}
          onPick={(v) => onChange({ ...part, logo_layout: v })}
        />
        <fieldset>
          <legend className={ui.label}>Colour</legend>
          <button
            type="button"
            aria-pressed={data.grayscale}
            onClick={() => onChange({ ...part, logo_grayscale: !data.grayscale })}
            className={`${ui.button} min-h-10 ${data.grayscale ? PICKED : ""}`}
          >
            Grey until hover
          </button>
        </fieldset>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className={ui.label}>Logos ({logos.length} of {LOGO_STRIP_MAX})</span>
        </div>
        {logos.map((item, idx) => (
          <LogoRow
            key={item.id}
            item={item}
            index={idx}
            total={logos.length}
            pid={pid}
            storeId={storeId}
            onUpdate={(patch) => updateLogo(idx, patch)}
            onMove={(dir) => moveLogo(idx, dir)}
            onRemove={() => removeLogo(idx)}
          />
        ))}
        {logos.length < LOGO_STRIP_MAX && (
          <button type="button" className={ui.button} onClick={addLogo}>
            <Plus className="h-4 w-4" />
            Add another logo
          </button>
        )}
      </div>

      <div>
        <span className={ui.label}>Preview</span>
        <div className="overflow-hidden rounded-lg border border-[#E5E0DA] bg-white p-5 sm:p-6">
          {filled.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-4 text-center text-[#756D67]">
              <Award className="mb-2 h-5 w-5" aria-hidden="true" />
              <p className="text-sm">Add a logo picture or brand name above to show this strip.</p>
              <p className="mt-1 text-xs">Hidden on your live {w.site} until at least one logo is filled in.</p>
            </div>
          ) : (
            <div className="text-center">
              {data.label && (
                <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[#6B625D]">{data.label}</p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-6">
                {filled.map((item) =>
                  item.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={item.id}
                      src={item.image_url}
                      alt={item.name}
                      className={`h-8 w-auto max-w-[120px] object-contain ${data.grayscale ? "grayscale opacity-75 hover:grayscale-0 hover:opacity-100 transition" : ""}`}
                    />
                  ) : (
                    <span
                      key={item.id}
                      className={`inline-flex h-8 items-center text-sm font-black uppercase tracking-[0.2em] text-[#141312] ${data.grayscale ? "opacity-65 hover:opacity-100 transition" : ""}`}
                    >
                      {item.name}
                    </span>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
