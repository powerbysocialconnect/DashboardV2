"use client";

import { useRef, useState, type CSSProperties } from "react";
import { ImageIcon, Loader2, Upload } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import { LOOK_SPACES, lookRender, type LookBackground, type LookSpace, type PartLook } from "@/lib/pages/parts/look";
import { ChoiceRow, type Part } from "./shared";

const BG_LABELS: Record<LookBackground, string> = { none: "None", brand: "Theme colour", photo: "Photo" };
const SPACE_LABELS: Record<LookSpace, string> = { none: "None", s: "Small", m: "Medium", l: "Large" };

/** Colours used only in the editor preview, so a theme colour shows something sensible here. */
const PREVIEW_THEME: CSSProperties = { ["--pc-accent" as string]: "#141312", ["--pc-accent-text" as string]: "#FFFFFF" };

/** The look of one part: background, photo with darkness, and space above and below. */
export function LookField({ part, onChange }: { part: Part; onChange: (p: Part) => void }) {
  const pid = part.id;
  const look: PartLook = (part.look as PartLook | undefined) ?? {};
  const background: LookBackground = look.background ?? "none";
  const above: LookSpace = look.spaceAbove ?? "none";
  const below: LookSpace = look.spaceBelow ?? "none";
  const darkness = look.darkness ?? 40;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const setLook = (patch: PartLook) => onChange({ ...part, look: { ...look, ...patch } });

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data?.url) throw new Error(data?.error || "The picture did not upload.");
      setLook({ background: "photo", backgroundImage: data.url });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The picture did not upload.");
    } finally {
      setBusy(false);
    }
  }

  const rendered = lookRender({ ...look, background });
  const previewClass = rendered?.className ?? "";
  const previewStyle: CSSProperties = { ...PREVIEW_THEME, ...(rendered?.style ?? {}) };

  return (
    <div className="space-y-5 rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-4">
      <p className="text-sm font-semibold">Look of this part</p>

      <ChoiceRow<LookBackground>
        legend="Background"
        value={background}
        options={(["none", "brand", "photo"] as const).map((v) => ({ value: v, label: BG_LABELS[v] }))}
        onPick={(v) => setLook({ background: v })}
      />

      {background === "photo" && (
        <div className="space-y-3">
          <span className={ui.label}>Background photo</span>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-20 w-28 items-center justify-center overflow-hidden rounded-lg border border-[#E5E0DA] bg-white">
              {look.backgroundImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={look.backgroundImage} alt="" className="h-full w-full object-cover" />
              ) : (
                <ImageIcon className="h-6 w-6 text-[#756D67]" aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={ui.button} onClick={() => input.current?.click()} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {look.backgroundImage ? "Change photo" : "Add a photo"}
              </button>
              {look.backgroundImage && (
                <button type="button" className={ui.button} onClick={() => setLook({ backgroundImage: undefined })}>
                  Remove photo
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
          <div>
            <label htmlFor={`${pid}-dark`} className={ui.label}>
              Darkness: {darkness}%
            </label>
            <input
              id={`${pid}-dark`}
              type="range"
              min={0}
              max={80}
              step={5}
              value={darkness}
              onChange={(e) => setLook({ darkness: Number(e.target.value) })}
              className="block min-h-10 w-full accent-[#141312]"
            />
            <p className="mt-1 text-sm text-[#6B625D]">A darker veil makes the words easier to read. Text turns white on a photo.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <ChoiceRow<LookSpace>
          legend="Space above"
          value={above}
          options={LOOK_SPACES.map((v) => ({ value: v, label: SPACE_LABELS[v] }))}
          onPick={(v) => setLook({ spaceAbove: v })}
        />
        <ChoiceRow<LookSpace>
          legend="Space below"
          value={below}
          options={LOOK_SPACES.map((v) => ({ value: v, label: SPACE_LABELS[v] }))}
          onPick={(v) => setLook({ spaceBelow: v })}
        />
      </div>

      <div>
        <span className={ui.label}>Preview</span>
        <div className="overflow-hidden rounded-lg border border-[#E5E0DA] bg-white">
          <div className={`${previewClass} px-5`} style={previewStyle}>
            <div className="mx-auto max-w-md rounded-md border border-dashed border-current/40 px-4 py-5 text-center text-sm">
              {background === "photo" && !look.backgroundImage ? "Add a photo to see it here." : "Your part sits here."}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
