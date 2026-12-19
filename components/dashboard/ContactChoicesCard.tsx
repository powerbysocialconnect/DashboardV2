"use client";

import { useEffect, useState } from "react";
import { ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CONTACT_NEED_LIMITS } from "@/lib/portfolio/model";
import { DEFAULT_UI_STRINGS } from "@/lib/themes/uiStrings";

/** The owner's "what do you need" question for the website contact form. */
export function ContactChoicesCard({ storeId }: { storeId: string }) {
  const [label, setLabel] = useState("");
  const [choices, setChoices] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const url = `/api/dashboard/stores/${storeId}/contact-form`;

  useEffect(() => {
    fetch(url)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((json) => {
        setLabel(json.label || "");
        setChoices((json.options || []).join("\n"));
        setReady(true);
      })
      .catch(() => setStatus({ ok: false, text: "Could not load your choices. Reload the page to try again." }));
  }, [url]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, options: choices.split("\n") }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not save. Please try again.");
      setChoices(json.options.join("\n"));
      setStatus({
        ok: true,
        text: json.options.length
          ? "Saved. Visitors can now pick one on your contact form."
          : "Saved. The question is off because there are no choices.",
      });
    } catch (err) {
      setStatus({ ok: false, text: err instanceof Error ? err.message : "Could not save. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ListChecks aria-hidden="true" className="h-4 w-4" />
          Contact form choices
        </CardTitle>
        <CardDescription>
          Ask visitors what they need. Leave the choices empty to keep your form without this question.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="max-w-xl space-y-4">
          <div className="space-y-2">
            <Label htmlFor="need-label">Question</Label>
            <Input
              id="need-label"
              maxLength={CONTACT_NEED_LIMITS.label}
              placeholder={DEFAULT_UI_STRINGS.contactNeed}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              disabled={!ready}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="need-options">Choices, one per line</Label>
            <Textarea
              id="need-options"
              rows={4}
              value={choices}
              onChange={(e) => setChoices(e.target.value)}
              disabled={!ready}
              aria-describedby="need-options-help"
            />
            <p id="need-options-help" className="text-xs text-muted-foreground">
              Up to {CONTACT_NEED_LIMITS.options} choices.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!ready || saving} className="min-h-11">
              {saving ? "Saving" : "Save choices"}
            </Button>
            {status && (
              <p role="status" className={status.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
                {status.text}
              </p>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
