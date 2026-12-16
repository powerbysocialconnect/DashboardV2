"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import { SocialIcon } from "@/components/themes/shared/SocialLinks";
import {
  SOCIAL_PLATFORMS,
  SOCIAL_RULES,
  isSocialPlatform,
  socialRowError,
  type SocialPlatform,
  type SocialRow,
} from "@/lib/social/links";

const iconButton =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#5F5852] hover:bg-[#F5F3F1] hover:text-[#141312] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141312] disabled:pointer-events-none disabled:opacity-30";

/** The owner's list of social links: add a network, type a link or @name, reorder, remove. */
export function SocialLinksField({
  rows,
  saved,
  onChange,
  showErrors = false,
  idPrefix,
}: {
  rows: SocialRow[];
  saved: SocialRow[];
  onChange: (rows: SocialRow[]) => void;
  /** After a save attempt every problem shows, not only the boxes already left. */
  showErrors?: boolean;
  idPrefix: string;
}) {
  const [left, setLeft] = useState<Set<SocialPlatform>>(() => new Set());
  const [added, setAdded] = useState<SocialPlatform | null>(null);
  const inputs = useRef<Partial<Record<SocialPlatform, HTMLInputElement | null>>>({});
  const unused = SOCIAL_PLATFORMS.filter((p) => !rows.some((r) => r.platform === p));

  useEffect(() => {
    if (!added) return;
    inputs.current[added]?.focus();
    setAdded(null);
  }, [added]);

  const move = (index: number, by: -1 | 1) => {
    const next = [...rows];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };

  return (
    <div className="space-y-3" data-testid="social-links-field">
      {rows.length === 0 ? (
        <p className={`text-sm ${ui.muted}`}>No social links yet. Add the networks you use.</p>
      ) : (
        <ul className="divide-y divide-[#E5E0DA] rounded-xl border border-[#E5E0DA] bg-white">
          {rows.map((row, index) => {
            const { label, hint } = SOCIAL_RULES[row.platform];
            const id = `${idPrefix}-${row.platform}`;
            const error = showErrors || left.has(row.platform) ? socialRowError(row, saved) : "";
            return (
              <li key={row.platform} className="px-3 py-2" data-platform={row.platform}>
                <div className="flex items-center gap-1">
                  <SocialIcon platform={row.platform} className="h-5 w-5 shrink-0 text-[#141312]" />
                  <label htmlFor={id} className="min-w-0 flex-1 truncate pl-2 text-sm font-semibold">
                    {label}
                  </label>
                  <button type="button" className={iconButton} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${label} up`}>
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button type="button" className={iconButton} disabled={index === rows.length - 1} onClick={() => move(index, 1)} aria-label={`Move ${label} down`}>
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button type="button" className={iconButton} onClick={() => onChange(rows.filter((r) => r.platform !== row.platform))} aria-label={`Remove ${label}`}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <input
                  id={id}
                  ref={(el) => {
                    inputs.current[row.platform] = el;
                  }}
                  className={ui.input}
                  value={row.value}
                  placeholder={hint}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  inputMode={row.platform === "email" ? "email" : row.platform === "whatsapp" ? "tel" : "url"}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${id}-error` : undefined}
                  onBlur={() => setLeft((prev) => new Set(prev).add(row.platform))}
                  onChange={(e) => onChange(rows.map((r) => (r.platform === row.platform ? { ...r, value: e.target.value } : r)))}
                />
                {error && (
                  <p id={`${id}-error`} role="alert" className="mt-1 flex items-start gap-1.5 text-sm text-[#A32929]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {error}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {unused.length > 0 && (
        <div className="relative max-w-xs">
          <Plus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" />
          <select
            className={`${ui.input} !pl-9`}
            value=""
            aria-label="Add a social network"
            onChange={(e) => {
              const platform = e.target.value;
              if (!isSocialPlatform(platform)) return;
              setLeft((prev) => {
                const next = new Set(prev);
                next.delete(platform);
                return next;
              });
              onChange([...rows, { platform, value: "" }]);
              setAdded(platform);
            }}
          >
            <option value="" disabled>
              Add a network
            </option>
            {unused.map((p) => (
              <option key={p} value={p}>
                {SOCIAL_RULES[p].label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
