"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  StallLoadState,
  StallMessage,
  StallPageHead,
} from "@/components/stalls/StallDashboardShell";
import {
  StallDomainBuyCard,
  type DomainOrderStatus,
} from "@/components/stalls/StallDomainBuyCard";
import { StallConfirm } from "@/components/stalls/StallSheet";
import { DashIcon } from "@/components/stalls/StallIcon";
import { useActiveStall } from "@/components/stalls/useActiveStall";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import { describeDomainError } from "@/lib/domains/guideStatus";

interface DnsRecord {
  type: string;
  host: string;
  value: string;
  note?: string;
}
interface DomainRow {
  id: string;
  domain: string;
  is_primary: boolean;
  verification_status:
    "pending" | "verifying" | "verified" | "failed" | "removed";
  ssl_status: "pending" | "active" | "failed";
  dns_records?: DnsRecord[] | null;
  last_error?: string | null;
}
interface DomainState {
  allowed: boolean;
  tier?: "plus" | "pro";
  message?: string;
  upgradeUrl?: string | null;
  gifted: boolean;
  defaultAddress: string;
  domains: DomainRow[];
  orders?: DomainOrderStatus[];
  purchaseAvailable: boolean;
}

function statusOf(row: DomainRow): {
  label: string;
  tone: "ok" | "wait" | "bad";
} {
  if (row.verification_status === "verified" && row.ssl_status === "active")
    return { label: "Live", tone: "ok" };
  if (row.verification_status === "verified")
    return { label: "Securing your address", tone: "wait" };
  if (row.verification_status === "failed")
    return { label: "Needs attention", tone: "bad" };
  return { label: "Waiting for DNS", tone: "wait" };
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="pc-sd-icon-btn"
      aria-label={`Copy ${label}`}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      <DashIcon name={done ? "check" : "copy"} />
    </button>
  );
}

export default function StallDomainPage() {
  const stall = useActiveStall();
  const current = getStallPlanLimits(stall.planName);
  const [state, setState] = useState<DomainState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [removing, setRemoving] = useState<DomainRow | null>(null);
  const connectInputRef = useRef<HTMLInputElement | null>(null);
  const searchParams = useSearchParams();
  const activeOrderId = searchParams.get("order");
  const cancelledReturn = searchParams.get("cancelled") === "1";

  const base = `/api/dashboard/stores/${stall.id}/stall-domains`;

  const load = useCallback(async () => {
    try {
      const res = await fetch(base, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(json.error || "We could not load your domains.");
      setState(json as DomainState);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "We could not load your domains.",
      );
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  async function call(
    path: string,
    method: string,
    key: string,
    body?: unknown,
    okText?: string,
  ) {
    setBusy(key);
    setMessage(null);
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({
          ok: false,
          text:
            describeDomainError(json.error) ||
            json.error ||
            "That did not work. Please try again.",
        });
      } else {
        if (okText) setMessage({ ok: true, text: okText });
        if (method === "POST" && path === "") setInput("");
        await load();
      }
    } catch {
      setMessage({
        ok: false,
        text: "We could not reach the server. Please try again.",
      });
    }
    setBusy(null);
  }

  const domains = state?.domains ?? [];
  const locked = state ? !state.allowed : false;

  return (
    <>
      <StallPageHead
        title="Your own domain"
        badge={`${stall.name} · ${current.shortLabel}`}
        back={{ href: "/dashboard/stall", label: "Overview" }}
      />
      <StallMessage message={message} />
      {loadError ? (
        <StallLoadState error={loadError} onRetry={() => void load()} />
      ) : null}
      {!state && !loadError ? (
        <StallLoadState error={null} onRetry={() => void load()} />
      ) : null}
      {state ? (
        <div className="pc-sd-column">
          {locked ? (
            <section className="pc-sd-card pc-sd-upgrade">
              <h2>Use your own address</h2>
              <p className="pc-sd-hint">
                {state.message} Visitors then see your stall at something like{" "}
                <b>stall.yourname.com</b> instead of {state.defaultAddress}.
              </p>
              {state.upgradeUrl ? (
                <Link className="pc-sd-btn is-primary" href={state.upgradeUrl}>
                  See Plus and Pro
                </Link>
              ) : null}
              {domains.length > 0 ? (
                <p className="pc-sd-lock-note">
                  Your plan no longer includes this. Your connected address
                  keeps working for 14 days, then your stall goes back to{" "}
                  {state.defaultAddress}.
                </p>
              ) : null}
            </section>
          ) : (
            <section className="pc-sd-card">
              <h2>Connect a domain you own</h2>
              <p className="pc-sd-hint">
                Type the address you bought, such as stall.yourname.com. We show
                you the DNS records to add at the company you bought it from.
              </p>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (input.trim())
                    void call(
                      "",
                      "POST",
                      "connect",
                      { domain: input.trim() },
                      "Domain added. Add the DNS records below.",
                    );
                }}
              >
                <label className="pc-sd-field">
                  <span>Domain</span>
                  <input
                    ref={connectInputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="stall.yourname.com"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={253}
                    required
                  />
                </label>
                <button
                  type="submit"
                  className="pc-sd-btn is-primary pc-sd-group"
                  disabled={busy !== null || !input.trim()}
                >
                  {busy === "connect" ? "Adding..." : "Connect domain"}
                </button>
              </form>
              {state.gifted ? (
                <p className="pc-sd-hint">
                  Your plan is a gift from PixeoCommerce, and this is included.
                </p>
              ) : null}
            </section>
          )}

          {domains.map((row) => {
            const st = statusOf(row);
            const records = Array.isArray(row.dns_records)
              ? row.dns_records
              : [];
            return (
              <section key={row.id} className="pc-sd-card">
                <div className="pc-sd-feature-head">
                  <h2 style={{ overflowWrap: "anywhere" }}>{row.domain}</h2>
                  <span
                    className={`pc-sd-badge ${st.tone === "ok" ? "is-ok" : "is-neutral"}`}
                  >
                    {st.label}
                  </span>
                </div>
                {row.is_primary ? (
                  <p className="pc-sd-hint">Main address for your stall.</p>
                ) : null}
                {!locked && st.tone !== "ok" ? (
                  <>
                    <p className="pc-sd-hint">
                      Add these at the company where you bought the domain. It
                      can take a few minutes, sometimes a few hours, to start
                      working.
                    </p>
                    <ul
                      className="pc-sd-list"
                      style={{ listStyle: "none", padding: 0 }}
                    >
                      {records.map((rec) => (
                        <li
                          key={`${rec.type}-${rec.host}-${rec.value}`}
                          className="pc-sd-card"
                          style={{ boxShadow: "none" }}
                        >
                          <p className="pc-sd-hint">
                            <b>{rec.type}</b> record
                          </p>
                          {(
                            [
                              ["Name", rec.host],
                              ["Value", rec.value],
                            ] as const
                          ).map(([label, value]) => (
                            <div
                              key={label}
                              className="pc-sd-row"
                              style={{ gap: 8, alignItems: "center" }}
                            >
                              <span
                                style={{
                                  minWidth: 0,
                                  flex: 1,
                                  overflowWrap: "anywhere",
                                  fontSize: 14,
                                }}
                              >
                                <small
                                  style={{ display: "block", opacity: 0.7 }}
                                >
                                  {label}
                                </small>
                                {value}
                              </span>
                              <CopyButton
                                value={value}
                                label={`${rec.type} ${label.toLowerCase()}`}
                              />
                            </div>
                          ))}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {row.last_error && st.tone === "bad" ? (
                  <p className="pc-sd-message is-error">
                    {describeDomainError(row.last_error) || row.last_error}
                  </p>
                ) : null}
                <div className="pc-sd-plan-actions">
                  {!locked && st.tone !== "ok" ? (
                    <button
                      type="button"
                      className="pc-sd-btn is-primary"
                      disabled={busy !== null}
                      onClick={() =>
                        void call(
                          `/${row.id}/check`,
                          "POST",
                          `check-${row.id}`,
                          undefined,
                          "Checked. The status is updated below.",
                        )
                      }
                    >
                      {busy === `check-${row.id}` ? "Checking..." : "Check now"}
                    </button>
                  ) : null}
                  {!locked && st.tone === "ok" && !row.is_primary ? (
                    <button
                      type="button"
                      className="pc-sd-btn"
                      disabled={busy !== null}
                      onClick={() =>
                        void call(
                          `/${row.id}/primary`,
                          "POST",
                          `primary-${row.id}`,
                          undefined,
                          "This is now your main address.",
                        )
                      }
                    >
                      Make main address
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="pc-sd-btn"
                    disabled={busy !== null}
                    onClick={() => setRemoving(row)}
                  >
                    Remove
                  </button>
                </div>
              </section>
            );
          })}

          {locked ? null : (
            <StallDomainBuyCard
              baseUrl={base}
              purchaseAvailable={state.purchaseAvailable}
              orders={state.orders}
              activeOrderId={activeOrderId}
              cancelledReturn={cancelledReturn}
              onFocusConnect={(prefill) => {
                if (prefill) setInput(prefill);
                connectInputRef.current?.focus();
                connectInputRef.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                });
              }}
              onChanged={load}
            />
          )}
        </div>
      ) : null}
      <StallConfirm
        open={removing !== null}
        title="Remove this domain?"
        body={`${removing?.domain ?? "This domain"} stops showing your stall. Your free address ${state?.defaultAddress ?? ""} keeps working.`}
        confirmLabel="Remove domain"
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          const row = removing;
          setRemoving(null);
          if (row)
            void call(
              `/${row.id}`,
              "DELETE",
              `remove-${row.id}`,
              undefined,
              "Domain removed.",
            );
        }}
      />
    </>
  );
}
