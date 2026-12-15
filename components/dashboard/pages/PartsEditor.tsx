"use client";

import { ArrowDown, ArrowUp, Minus, Trash2 } from "lucide-react";
import type { PageSection } from "@/types/database";
import { partKind, type OwnerPartKind } from "@/lib/pages/ownerPageContent";
import { ui } from "@/components/dashboard/dashboard-shell";
import { PART_ADDERS, PART_DEFS, partDef } from "@/lib/pages/parts";
import { PART_EDITORS } from "./parts";
import { LookField } from "./parts/LookField";
import type { Part } from "./parts/shared";
import { PresetPicker } from "./PresetPicker";
import { TextStyleFields } from "./style/TextStyleFields";
import { useThemeColours } from "./style/useThemeColours";

/** Parts that get "Text fonts and colours". The button banner gets fonts only. */
const STYLED_KINDS = new Set(["title", "text", "image", "button"]);

export interface PageChoice {
  slug: string;
  title: string;
}

const OTHER_META = {
  name: "Special part",
  hint: "Made by your theme. You can move or remove it here.",
};

function KindIcon({ kind }: { kind: OwnerPartKind | "other" }) {
  const Icon = kind === "other" ? Minus : partDef(kind).icon;
  return <Icon className="h-4 w-4" />;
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
  const add = (make: () => PageSection) => onChange([...parts, make() as Part]);
  const themeColours = useThemeColours(storeId);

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
        const meta = kind === "other" ? OTHER_META : partDef(kind);
        const Editor = kind === "other" ? null : PART_EDITORS[kind];
        return (
          <section key={part.id} className={`${ui.panel} overflow-hidden`} aria-label={`${meta.name}, part ${i + 1}`}>
            <header className="flex items-center justify-between gap-3 border-b border-[#E5E0DA] bg-[#FAFAFA] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-[#6B625D]">
                  <KindIcon kind={kind} />
                </span>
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
              {Editor ? (
                <div className="space-y-5">
                  <Editor
                    part={part}
                    storeId={storeId}
                    pages={pages}
                    onChange={(p) => onChange(parts.map((x) => (x.id === part.id ? p : x)))}
                  />
                  {STYLED_KINDS.has(kind) && (
                    <TextStyleFields
                      part={part}
                      tokens={themeColours}
                      coloursAllowed={kind !== "button"}
                      onChange={(p) => onChange(parts.map((x) => (x.id === part.id ? p : x)))}
                    />
                  )}
                  <LookField part={part} onChange={(p) => onChange(parts.map((x) => (x.id === part.id ? p : x)))} />
                </div>
              ) : (
                <p className={ui.muted}>This part comes from your theme. You can move it or remove it, but not edit it here.</p>
              )}
            </div>
          </section>
        );
      })}
      <div className={`${ui.panel} p-4`}>
        <p className="mb-3 text-sm font-semibold">Add to this page</p>
        <div className="flex flex-wrap gap-2">
          {PART_ADDERS.map((a) => {
            const Icon = a.icon;
            return (
              <button key={a.id} type="button" className={ui.button} onClick={() => add(a.make)}>
                <Icon className="h-4 w-4" />
                {a.label}
              </button>
            );
          })}
        </div>
        <PresetPicker onAdd={(made) => onChange([...parts, ...(made as Part[])])} />
      </div>
    </div>
  );
}

export { PART_DEFS };
