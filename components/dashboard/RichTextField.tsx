"use client";

import React, { useMemo, useState } from "react";
import { generateHTML, generateJSON } from "@tiptap/html";
import { RichTextEditor } from "@/components/admin/pages/RichTextEditor";
import { getRichTextExtensions } from "@/lib/pages/richText";
import { MAX_PRODUCT_HTML_BYTES, looksLikeHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";

interface RichTextFieldProps {
  /** HTML (or plain text from older products). */
  value: string;
  /** Always receives sanitised HTML. */
  onChange: (html: string) => void;
  label?: string;
  id?: string;
  storeId?: string;
  placeholder?: string;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Plain-text descriptions become paragraphs so the editor can open them. */
function toHtml(value: string): string {
  if (!value) return "";
  if (looksLikeHtml(value)) return value;
  return value
    .split(/\r?\n\s*\r?\n|\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}

/**
 * Product description / tab body editor: visual (TipTap) or raw HTML, same sanitiser as the
 * storefront so what the merchant sees is what shoppers get.
 */
export default function RichTextField({ value, onChange, label, id, storeId, placeholder }: RichTextFieldProps) {
  const [mode, setMode] = useState<"visual" | "html">("visual");
  const [draft, setDraft] = useState("");
  const extensions = useMemo(() => getRichTextExtensions(), []);
  const html = useMemo(() => sanitizeProductHtml(toHtml(value)), [value]);
  const doc = useMemo(() => {
    try {
      return html ? (generateJSON(html, extensions) as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }, [html, extensions]);

  const tooBig = new TextEncoder().encode(mode === "html" ? draft : html).length > MAX_PRODUCT_HTML_BYTES;

  const switchTo = (next: "visual" | "html") => {
    if (next === mode) return;
    if (next === "html") {
      setDraft(html);
    } else {
      onChange(sanitizeProductHtml(draft));
    }
    setMode(next);
  };

  const tabClass = (active: boolean) =>
    `min-h-[44px] px-4 text-sm font-medium rounded-md transition-colors ${
      active ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div className="space-y-2" data-rich-text-field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {label ? (
          <label htmlFor={id} className="text-sm font-medium">
            {label}
          </label>
        ) : (
          <span />
        )}
        <div role="tablist" aria-label="Editor mode" className="inline-flex rounded-lg bg-muted p-1">
          <button type="button" role="tab" aria-selected={mode === "visual"} className={tabClass(mode === "visual")} onClick={() => switchTo("visual")}>
            Visual
          </button>
          <button type="button" role="tab" aria-selected={mode === "html"} className={tabClass(mode === "html")} onClick={() => switchTo("html")}>
            HTML
          </button>
        </div>
      </div>

      {mode === "visual" ? (
        <RichTextEditor
          valueDoc={doc}
          valueText=""
          storeId={storeId}
          placeholder={placeholder}
          onChange={(nextDoc) => {
            let out = "";
            try {
              out = generateHTML(nextDoc as any, extensions);
            } catch {
              out = "";
            }
            onChange(sanitizeProductHtml(out));
          }}
        />
      ) : (
        <>
          <textarea
            id={id}
            className="min-h-[220px] w-full rounded-md border bg-background p-3 font-mono text-[13px] leading-relaxed"
            value={draft}
            spellCheck={false}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => onChange(sanitizeProductHtml(draft))}
          />
          <p className="text-xs text-muted-foreground">
            Allowed: headings, lists, links, https images, tables and YouTube (no-cookie) videos. Scripts and styles are removed.
          </p>
        </>
      )}
      {tooBig && <p className="text-xs font-medium text-destructive">This is over 100 KB and will be cut when saved.</p>}
    </div>
  );
}
