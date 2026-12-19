"use client";

import { useEffect, useState } from "react";
import { normalizeStallSlug } from "@/lib/stalls/slug";

type Check = { slug: string; ok: boolean; text: string };

/** "name.pixeocommerce.com" with a live check that nobody else has it. */
export function StallLinkField({
  label,
  value,
  current,
  onChange,
  onAvailable,
}: {
  label: string;
  value: string;
  /** The stall's saved link, which is always fine to keep. */
  current?: string;
  onChange: (slug: string) => void;
  onAvailable: (ok: boolean) => void;
}) {
  const [check, setCheck] = useState<Check | null>(null);

  useEffect(() => {
    if (!value || value === current) {
      onAvailable(Boolean(value));
      return;
    }
    onAvailable(false);
    let cancelled = false;
    const timer = setTimeout(async () => {
      let next: Check;
      try {
        const res = await fetch(`/api/dashboard/stalls/check-slug?slug=${encodeURIComponent(value)}`);
        const json = await res.json();
        next = json.available
          ? { slug: value, ok: true, text: `${json.url} is free.` }
          : { slug: value, ok: false, text: json.error || "That link is not available." };
      } catch {
        next = { slug: value, ok: false, text: "We could not check this link. Check your connection." };
      }
      if (cancelled) return;
      setCheck(next);
      onAvailable(next.ok);
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, current, onAvailable]);

  const shown = value && value !== current ? (check?.slug === value ? check : null) : undefined;
  return (
    <div className="pc-sd-field">
      <label htmlFor="stall-link">{label}</label>
      <div className="pc-sd-link-input">
        <input
          id="stall-link"
          type="text"
          inputMode="url"
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby="stall-link-check"
          value={value}
          onChange={(e) => onChange(normalizeStallSlug(e.target.value) + (/[a-z0-9][\s-]$/i.test(e.target.value) ? "-" : ""))}
          onBlur={() => onChange(normalizeStallSlug(value))}
          placeholder="yourname"
        />
        <span>.pixeocommerce.com</span>
      </div>
      <p
        id="stall-link-check"
        role="status"
        className={`pc-sd-hint${shown ? (shown.ok ? " is-ok" : " is-error") : ""}`}
      >
        {shown === undefined ? "" : shown === null ? "Checking..." : shown.text}
      </p>
    </div>
  );
}
