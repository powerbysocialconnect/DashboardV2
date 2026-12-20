"use client";

import { useState, type FormEvent } from "react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { ChatSheet } from "@/components/stalls/chat/ChatSheet";
import { OfferFields } from "@/components/stalls/chat/ChatThreadView";
import { MESSAGE_MAX_CHARS, offerProblem, parseOfferPence } from "@/lib/stalls/messageRules";
import { poundsToPence } from "@/lib/stalls/pricing";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { useStall } from "./StallContext";

export type ContactMode = "offer" | "message";

/**
 * "Message seller" and "Make an offer" on stall pages. The first message goes from here; the answer and
 * the private chat link arrive by email, so nobody needs an account.
 */
export function StallContactSheet({
  mode,
  onClose,
  item,
}: {
  mode: ContactMode | null;
  onClose: () => void;
  item?: { id: string; pricePounds: number; postagePounds: number };
}) {
  const { isPreview, isSample, name: stallName, stall } = useStall();
  const { subdomain } = useStorefront();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [amount, setAmount] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<ContactMode | null>(null);
  const offer = mode === "offer";

  function close() {
    setSent(null);
    setError("");
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!mode) return;
    if (!name.trim() || !email.trim()) return setError("Add your name and email.");
    if (offer && item) {
      const problem = offerProblem(parseOfferPence(amount), poundsToPence(item.pricePounds));
      if (problem) return setError(problem);
    } else if (!message.trim()) return setError("Write your message.");
    if (isPreview || isSample) return setError("This is a preview, so nothing was sent.");
    setBusy(true);
    setError("");
    const res = await fetch("/api/stalls/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subdomain,
        itemId: item?.id,
        name,
        email,
        message,
        offer: offer ? amount : undefined,
        website,
      }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) return setError(json.error || "Could not send. Check your connection and try again.");
    setMessage("");
    setAmount("");
    setSent(mode);
  }

  return (
    <ChatSheet
      open={mode !== null}
      title={sent ? "Check your email" : offer ? "Make an offer" : "Message seller"}
      onClose={close}
    >
      {sent ? (
        <div role="status">
          <p>
            Your {sent === "offer" ? "offer" : "message"} is on its way to {stallName}. We emailed a private chat link
            to {email}. You get an email when the seller answers.
          </p>
          <p className="pc-chat-hint">
            No email? Check spam. If you turned stall emails off before, turn them back on from the link in an earlier
            stall email.
          </p>
          <button type="button" className="pc-chat-btn is-primary is-wide" onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          {offer && item ? (
            <OfferFields
              value={amount}
              onChange={setAmount}
              itemPence={poundsToPence(item.pricePounds)}
              postagePounds={item.postagePounds}
              currency={normalizeStallCurrency(stall?.currency)}
              buyerProtection={stall?.buyerProtection !== false}
            />
          ) : null}
          <label className="pc-chat-field">
            <span>Your name</span>
            <input autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="pc-chat-field">
            <span>Email</span>
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="pc-chat-field">
            <span>{offer ? "Message (optional)" : "Message"}</span>
            <textarea
              rows={3}
              maxLength={MESSAGE_MAX_CHARS}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <label className="pc-chat-trap" aria-hidden="true">
            Website
            <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </label>
          {error ? (
            <p className="pc-chat-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="pc-chat-btn is-primary is-wide" disabled={busy}>
            {busy ? "Sending..." : offer ? "Send offer" : "Send message"}
          </button>
          <p className="pc-chat-hint">
            {offer
              ? "An offer waits 48 hours. An accepted price is held for 24 hours, but the item is not reserved until paid."
              : "Links are not allowed in a first message. Pay only through the stall checkout."}
          </p>
        </form>
      )}
    </ChatSheet>
  );
}
