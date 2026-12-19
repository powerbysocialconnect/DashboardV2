"use client";

import { useRef, useState } from "react";
import { ImageIcon, Loader2, Upload } from "lucide-react";
import type { PageSection } from "@/types/database";
import { ui } from "@/components/dashboard/dashboard-shell";

export type Part = PageSection & Record<string, any>;

export interface PartEditorProps {
  part: Part;
  onChange: (p: Part) => void;
  storeId: string;
  pages: { slug: string; title: string }[];
}

export const PICKED = "!border-[#141312] !bg-[#141312] !text-white";

/** A row of plain-word choices. Shown as pressed buttons, so keyboard and screen readers work. */
export function ChoiceRow<T extends string>({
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
            className={`${ui.button} min-h-10 ${value === o.value ? PICKED : ""}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode }) {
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

export function PictureField({ part, onChange }: { part: Part; onChange: (p: Part) => void }) {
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
