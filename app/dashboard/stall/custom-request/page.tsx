"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { StallFieldSelect } from "@/components/stalls/StallFieldSelect";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { currencySymbol } from "@/lib/stalls/currencies";

type Status = "new" | "reviewing" | "quoted" | "closed";

interface CustomRequest {
  id: string;
  contact_email: string;
  summary: string;
  budget_range: string;
  deadline: string | null;
  reference_urls: string[];
  status: Status;
  created_at: string;
}

const STATUS_WORDS: Record<Status, { label: string; note: string; tone: "ok" | "neutral" }> = {
  new: { label: "Received", note: "We have your request and will read it soon.", tone: "neutral" },
  reviewing: { label: "Being reviewed", note: "We are looking at what you asked for.", tone: "neutral" },
  quoted: { label: "Quote sent", note: "Check your email for our quote and next steps.", tone: "ok" },
  closed: { label: "Closed", note: "This request is finished. Send a new one any time.", tone: "neutral" },
};

const MAX_LINKS = 5;

const dayLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default function StallCustomRequestPage() {
  const stall = useActiveStall();
  const { data, error, reload } = useStallData<{ requests: CustomRequest[] }>(stall.id, "custom-stall-request");
  const symbol = currencySymbol(stall.currency ?? "GBP");

  const budgets = [
    `Under ${symbol}500`,
    `${symbol}500 to ${symbol}1,000`,
    `${symbol}1,000 to ${symbol}2,500`,
    `${symbol}2,500 to ${symbol}5,000`,
    `Over ${symbol}5,000`,
    "Not sure yet",
  ];

  const [email, setEmail] = useState("");
  const [summary, setSummary] = useState("");
  const [budget, setBudget] = useState("");
  const [deadline, setDeadline] = useState("");
  const [links, setLinks] = useState<string[]>([""]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // Which reference link the error belongs to, so it can show under that field too.
  const [linkError, setLinkError] = useState<{ index: number; text: string } | null>(null);

  const latest = data?.requests[0] ?? null;
  const earlier = data?.requests.slice(1) ?? [];
  // While the latest request is still open, a second one only confuses things.
  const waiting = latest !== null && latest.status !== "closed";
  const [composing, setComposing] = useState(false);
  const showForm = !latest || composing || latest.status === "closed";

  function setLink(i: number, value: string) {
    setLinkError(null);
    setLinks((prev) => prev.map((v, idx) => (idx === i ? value : v)));
  }

  async function send() {
    setMessage(null);
    const badLink = links.findIndex((l) => l.trim() !== "" && !/^https:\/\//i.test(l.trim()));
    if (badLink >= 0) {
      const text = "Links must start with https://.";
      setLinkError({ index: badLink, text });
      setMessage({ ok: false, text });
      return;
    }
    setLinkError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/custom-stall-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(email.trim() ? { contact_email: email.trim() } : {}),
          summary,
          budget_range: budget,
          deadline: deadline.trim() || undefined,
          reference_urls: links.map((l) => l.trim()).filter(Boolean),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (/link/i.test(String(json.error || ""))) {
          const first = links.findIndex((l) => l.trim() !== "");
          setLinkError({ index: Math.max(first, 0), text: json.error });
        }
        setMessage({
          ok: false,
          text:
            res.status === 429
              ? "You have sent a request recently. Wait a little before sending another."
              : json.error || "We could not send your request. Try again.",
        });
        return;
      }
      setSummary("");
      setBudget("");
      setDeadline("");
      setLinks([""]);
      setComposing(false);
      setMessage({ ok: true, text: "Request sent. We will email you." });
      await reload();
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`pc-owner-page is-custom${data && Number(Boolean(latest)) + Number(earlier.length > 0) + Number(showForm) === 1 ? " is-single" : ""}`}>
      <StallPageHead title="Custom stall" />
      <StallMessage message={message} />
      {!data ? (
        <StallLoadState error={error} onRetry={reload} />
      ) : (
        <div className="pc-sd-columns">
          {latest || earlier.length > 0 ? (
          <div className="pc-sd-column">
            {latest ? (
              <section className="pc-sd-card">
                <h2>Your request</h2>
                <p className="pc-sd-marks">
                  <span className={`pc-sd-badge ${STATUS_WORDS[latest.status].tone === "ok" ? "is-ok" : "is-neutral"}`}>
                    {STATUS_WORDS[latest.status].label}
                  </span>
                </p>
                <p className="pc-sd-hint">{STATUS_WORDS[latest.status].note}</p>
                <dl className="pc-sd-cr-facts">
                  <div>
                    <dt>Sent</dt>
                    <dd>{dayLabel(latest.created_at)}</dd>
                  </div>
                  <div>
                    <dt>Budget</dt>
                    <dd>{latest.budget_range}</dd>
                  </div>
                  <div>
                    <dt>Wanted by</dt>
                    <dd>{latest.deadline || "Flexible"}</dd>
                  </div>
                  <div>
                    <dt>Reply to</dt>
                    <dd>{latest.contact_email}</dd>
                  </div>
                </dl>
                <p className="pc-sd-cr-summary">{latest.summary}</p>
                {waiting && !composing ? (
                  <div>
                    <button type="button" className="pc-sd-btn is-primary" onClick={() => setComposing(true)}>
                      Send another request
                    </button>
                  </div>
                ) : null}
              </section>
            ) : null}
            {earlier.length > 0 ? (
              <section className="pc-sd-card">
                <h2>Earlier requests</h2>
                <ul className="pc-sd-cr-list">
                  {earlier.map((r) => (
                    <li key={r.id}>
                      <span>{dayLabel(r.created_at)}</span>
                      <span className="pc-sd-badge is-neutral">{STATUS_WORDS[r.status].label}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
          ) : null}

          <div className="pc-sd-column">
            {showForm ? (
              <form
                noValidate
                className="pc-sd-card"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                <h2>Request a custom stall</h2>
                <p className="pc-sd-hint">
                  Want something built just for you? Tell us what you have in mind. We reply by email with a quote.
                </p>
                <div className="pc-sd-group">
                  <label className="pc-sd-field">
                    <span>What do you want?</span>
                    <textarea
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      minLength={10}
                      maxLength={2000}
                      rows={6}
                      required
                      placeholder="The look you want, the pages or features you need, anything that matters to you."
                    />
                  </label>
                  <label className="pc-sd-field">
                    <span>Budget</span>
                    <StallFieldSelect value={budget} onValueChange={setBudget} placeholder="Choose a range" required aria-label="Budget" options={budgets.map((b) => ({ value: b, label: b }))} />
                  </label>
                  <label className="pc-sd-field">
                    <span>When do you need it? (optional)</span>
                    <input value={deadline} onChange={(e) => setDeadline(e.target.value)} maxLength={120} placeholder="For example, within six weeks" />
                  </label>
                  <label className="pc-sd-field">
                    <span>Contact email (optional)</span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      maxLength={254}
                      autoComplete="off"
                      placeholder="Leave empty to use your account email"
                    />
                  </label>
                  <div className="pc-sd-field">
                    <span>Links to stalls or sites you like (optional)</span>
                    {links.map((link, i) => (
                      <div key={i} className="pc-sd-cr-link">
                        <input
                          className={linkError?.index === i ? "is-invalid" : undefined}
                          aria-invalid={linkError?.index === i || undefined}
                          type="url"
                          value={link}
                          onChange={(e) => setLink(i, e.target.value)}
                          maxLength={300}
                          placeholder="https://"
                          aria-label={`Reference link ${i + 1}`}
                        />
                        {links.length > 1 ? (
                          <button
                            type="button"
                            className="pc-sd-btn"
                            aria-label={`Remove link ${i + 1}`}
                            onClick={() => setLinks((prev) => prev.filter((_, idx) => idx !== i))}
                          >
                            <X size={16} strokeWidth={1.6} aria-hidden="true" />
                          </button>
                        ) : null}
                        {linkError?.index === i ? (
                          <p className="pc-sd-field-error" role="alert" style={{ gridColumn: "1 / -1" }}>
                            {linkError.text}
                          </p>
                        ) : null}
                      </div>
                    ))}
                    {links.length < MAX_LINKS ? (
                      <div>
                        <button type="button" className="pc-sd-btn is-text" onClick={() => setLinks((prev) => [...prev, ""])}>
                          Add another link
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="pc-sd-savebar" data-save-bar>
                  <button type="submit" className="pc-sd-btn is-primary" disabled={busy || summary.trim().length < 10 || !budget}>
                    {busy ? "Sending..." : "Send request"}
                  </button>
                  {composing && latest ? (
                    <button type="button" className="pc-sd-btn" onClick={() => setComposing(false)}>
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
