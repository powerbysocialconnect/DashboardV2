"use client";

import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { SocialLinksField } from "@/components/dashboard/SocialLinksField";
import { ui } from "@/components/dashboard/dashboard-shell";
import { useUnsavedChangesWarning } from "@/lib/dashboard/useUnsavedChangesWarning";
import { sameSocialRows, socialPayload, socialRowError, type SocialRow } from "@/lib/social/links";

/**
 * Social links inside the theme editor's Footer part. They belong to the whole site, not to
 * the theme draft, so they save on their own through the same route as Brand and logo.
 */
export function EditorSocialLinks({
  storeId,
  siteWord,
  onSaved,
}: {
  storeId: string;
  siteWord: "website" | "store" | "site";
  onSaved: () => void;
}) {
  const [saved, setSaved] = useState<SocialRow[] | null>(null);
  const [rows, setRows] = useState<SocialRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const url = `/api/dashboard/stores/${storeId}/brand`;

  useEffect(() => {
    let live = true;
    fetch(url, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        if (!live) return;
        setSaved(data.socialRows);
        setRows(data.socialRows);
        setMessage(null);
      })
      .catch(() => live && setMessage({ error: true, text: "Could not load your social links." }));
    return () => {
      live = false;
    };
  }, [url, attempt]);

  async function save() {
    if (!saved) return;
    if (rows.some((r) => socialRowError(r, saved))) {
      setShowErrors(true);
      setMessage({ error: true, text: "Check the links marked above." });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(socialPayload(saved, rows)),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save your social links.");
      setShowErrors(false);
      setMessage({ error: false, text: "Social links saved." });
      setAttempt((n) => n + 1);
      onSaved();
    } catch (err) {
      setMessage({ error: true, text: err instanceof Error ? err.message : "Could not save your social links." });
    } finally {
      setSaving(false);
    }
  }

  const dirty = saved !== null && !sameSocialRows(saved, rows);
  useUnsavedChangesWarning(dirty);

  return (
    <div className="space-y-3 border-t pt-4" data-testid="editor-social-links">
      <div>
        <h3 className="text-sm font-semibold">Social links</h3>
        <p className={`mt-0.5 text-xs ${ui.muted}`}>Only the ones you fill in show on your {siteWord}. “Save social links” goes live at once, so save before you open another part.</p>
      </div>
      {saved && (
        <SocialLinksField
          idPrefix="editor-social"
          rows={rows}
          saved={saved}
          showErrors={showErrors}
          onChange={(next) => {
            setRows(next);
            setMessage(null);
          }}
        />
      )}
      {message && (
        <p role={message.error ? "alert" : "status"} className={`text-sm ${message.error ? "text-[#A32929]" : "text-[#1F6B3A]"}`}>
          {message.text}
        </p>
      )}
      {!saved && message?.error && (
        <button type="button" className={ui.button} onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      )}
      {dirty && (
        <button type="button" className={ui.primary} disabled={saving} onClick={() => void save()}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {saving ? "Saving…" : "Save social links"}
        </button>
      )}
    </div>
  );
}
