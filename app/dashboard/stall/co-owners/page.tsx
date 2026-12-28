"use client";

import Link from "next/link";
import { useState } from "react";
import { DashIcon } from "@/components/stalls/StallIcon";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallConfirm } from "@/components/stalls/StallSheet";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";

interface Member {
  id: string;
  user_id: string;
  role: string;
  email: string | null;
  created_at: string;
}

interface Invite {
  id: string;
  email_normalized: string;
  expires_at: string;
}

interface TeamData {
  role: "owner" | "co_owner";
  seatLimit: number;
  activeCoOwners: number;
  pendingInvites: number;
  overSeatLimitNotice: boolean;
  members: Member[];
  invites: Invite[];
}

type Say = { ok: boolean; text: string } | null;

const dayLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** What the person reads for each answer the server gives while inviting. */
function inviteProblem(status: number, code: string | undefined, fallback: string | undefined): string {
  if (code === "PLAN_UPGRADE_REQUIRED") return "Co-owners come with Plus (1 seat) and Pro (3 seats).";
  if (code === "ALREADY_INVITED") return "That email already has an invite waiting. Revoke it first to send a new one.";
  if (code === "SEAT_LIMIT_REACHED") return "All your co-owner seats are taken, counting invites that are still waiting.";
  if (status === 429) return "Too many invites sent. Wait a bit and try again.";
  return fallback || "We could not send this invite. Try again.";
}

export default function StallCoOwnersPage() {
  const stall = useActiveStall();
  // A stall that became a store is called a store, and its old stall plans are no longer for sale to it.
  const site = stall.upgraded ? "store" : "stall";
  const { data, error, reload } = useStallData<TeamData>(stall.id, "stall-members");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Say>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [leaving, setLeaving] = useState(false);

  const base = `/api/dashboard/stores/${stall.id}/stall-members`;

  async function send(url: string, init: RequestInit, done: string, failed: string): Promise<boolean> {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(url, init);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: init.method === "POST" && url.endsWith("/invites") ? inviteProblem(res.status, json.code, json.error) : json.error || failed });
        return false;
      }
      setMessage({ ok: true, text: done });
      await reload();
      return true;
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Check your connection and try again." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function invite() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage({ ok: false, text: "Enter a full email address, like name@example.com." });
      return;
    }
    const ok = await send(
      `${base}/invites`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) },
      `Invite sent to ${email.trim()}.`,
      "We could not send this invite."
    );
    if (ok) setEmail("");
  }

  async function leave() {
    setBusy(true);
    try {
      const res = await fetch(`${base}/leave`, { method: "POST" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setLeaving(false);
        setMessage({ ok: false, text: json.error || `We could not remove you from this ${site}.` });
        return;
      }
      // The stall is no longer theirs: reload so the frame picks another site.
      window.location.assign("/dashboard/stall");
    } catch {
      setLeaving(false);
      setMessage({ ok: false, text: "We could not reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  }

  const isOwner = data?.role === "owner";
  const used = data ? data.activeCoOwners + data.pendingInvites : 0;
  const full = data ? used >= data.seatLimit : true;

  return (
    <div className={`pc-owner-page is-team${data && data.role === "owner" && data.seatLimit === 0 ? " is-single" : ""}`}>
      <StallPageHead title="Co-owners" />
      <StallMessage message={message} />
      {!data ? (
        <StallLoadState error={error} onRetry={reload} />
      ) : data.role === "owner" && data.seatLimit === 0 ? (
        <section className="pc-sd-card pc-sd-co-lock">
          <span className="pc-sd-co-mark">
            <DashIcon name="lock" />
          </span>
          <h2>Co-owners come with Plus (1) and Pro (3)</h2>
          <p className="pc-sd-hint">
            Invite someone you trust to run the {site} with you. They can add items, ship orders and answer buyers.
            Billing, payouts and your {site} link stay with you.
          </p>
          <Link href="/dashboard/stall/plan?plan=plus" className="pc-sd-btn is-primary">
            Upgrade to Plus
          </Link>
        </section>
      ) : (
        <div className="pc-sd-columns">
          <div className="pc-sd-column">
            {isOwner ? (
              <section className="pc-sd-card">
                <div className="pc-sd-co-seats">
                  <strong>
                    {used} of {data.seatLimit}
                  </strong>
                  <span>{data.seatLimit === 1 ? "seat" : "seats"} used</span>
                </div>
                <div className="pc-owner-seatbar" aria-hidden="true">
                  <i style={{ width: `${Math.min(100, Math.round((used / Math.max(data.seatLimit, 1)) * 100))}%` }} />
                </div>
                <p className="pc-sd-hint">Pending invitations count toward your plan limit.</p>
                {data.overSeatLimitNotice ? (
                  <p className="pc-sd-co-notice" role="status">
                    Your plan now has fewer seats than you have co-owners. Everyone keeps access, but you cannot invite
                    more until you are within the limit.
                  </p>
                ) : null}
                <form
                  className="pc-sd-co-invite"
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    void invite();
                  }}
                >
                  <label className="pc-sd-field">
                    <span>Invite by email</span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      autoComplete="off"
                      maxLength={254}
                      required
                      disabled={full}
                    />
                  </label>
                  <button type="submit" className="pc-sd-btn is-primary" disabled={busy || full || !email.trim()}>
                    {busy ? "Sending..." : "Send invite"}
                  </button>
                </form>
                {full && !data.overSeatLimitNotice ? (
                  <p className="pc-sd-hint">
                    All seats are taken.{" "}
                    {data.seatLimit < 3 && !stall.upgraded ? <Link href="/dashboard/stall/plan?plan=pro">Pro has 3 seats.</Link> : null}
                  </p>
                ) : null}
              </section>
            ) : null}

            {isOwner && data.invites.length > 0 ? (
              <section className="pc-sd-card">
                <h2>Waiting for a reply</h2>
                <ul className="pc-sd-co-list">
                  {data.invites.map((inv) => (
                    <li key={inv.id}>
                      <div>
                        <strong>{inv.email_normalized}</strong>
                        <span className="pc-sd-hint">Invite expires {dayLabel(inv.expires_at)}</span>
                      </div>
                      <button
                        type="button"
                        className="pc-sd-btn"
                        disabled={busy}
                        onClick={() =>
                          void send(`${base}/invites/${inv.id}`, { method: "DELETE" }, "Invite revoked.", "We could not revoke this invite.")
                        }
                      >
                        Revoke
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <div className="pc-sd-column">
            <section className="pc-sd-card">
              <h2>Who runs this {site}</h2>
              <ul className="pc-sd-co-list">
                {data.members.map((m) => (
                  <li key={m.id}>
                    <div>
                      <strong>{m.email ?? "Email not available"}</strong>
                      {m.role === "owner" ? null : <span className="pc-sd-hint">Co-owner</span>}
                    </div>
                    {m.role === "owner" ? <span className="pc-owner-role">Owner</span> : null}
                    {isOwner && m.role === "co_owner" ? (
                      <button type="button" className="pc-sd-btn is-danger" disabled={busy} onClick={() => setRemoving(m)}>
                        Remove
                      </button>
                    ) : null}
                  </li>
                ))}
                {data.members.length === 0 ? (
                  <li>
                    <span className="pc-sd-hint">No co-owners yet. Invite someone and they will show up here.</span>
                  </li>
                ) : null}
              </ul>
            </section>

            {!isOwner ? (
              <section className="pc-sd-card">
                <h2>Leave this {site}</h2>
                <p className="pc-sd-hint">
                  You will lose access to {stall.name} straight away. The owner can invite you again later.
                </p>
                <div>
                  <button type="button" className="pc-sd-btn is-danger" disabled={busy} onClick={() => setLeaving(true)}>
                    Leave this {site}
                  </button>
                </div>
              </section>
            ) : null}
          </div>
        </div>
      )}

      <StallConfirm
        open={removing !== null}
        title="Remove this co-owner?"
        body={`${removing?.email ?? "This person"} will lose access to ${stall.name} straight away.`}
        confirmLabel="Remove co-owner"
        danger
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          const target = removing;
          setRemoving(null);
          void send(`${base}/${target.id}`, { method: "DELETE" }, "Co-owner removed.", "We could not remove this co-owner.");
        }}
      />
      <StallConfirm
        open={leaving}
        title={`Leave this ${site}?`}
        body={`You will lose access to ${stall.name} straight away.`}
        confirmLabel={`Leave ${site}`}
        danger
        onClose={() => setLeaving(false)}
        onConfirm={() => void leave()}
      />
    </div>
  );
}
