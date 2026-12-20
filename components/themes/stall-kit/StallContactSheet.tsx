"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { ChatSheet } from "@/components/stalls/chat/ChatSheet";
import { BuyerSignIn, fetchBuyer, onStallOwnHost, type SignedInBuyer } from "@/components/stalls/chat/BuyerSignIn";
import { OfferFields } from "@/components/stalls/chat/ChatThreadView";
import { MESSAGE_MAX_CHARS, offerProblem, parseOfferPence } from "@/lib/stalls/messageRules";
import { poundsToPence } from "@/lib/stalls/pricing";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { useStall } from "./StallContext";

export type ContactMode = "offer" | "message";
type Draft = { mode: ContactMode; name: string; message: string; amount: string; website: string };

/**
 * "Message seller" and "Make an offer" on stall pages. The buyer writes first and confirms their email
 * second; the text is kept and then sent. The server refuses anyone without a proven email.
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
  const [message, setMessage] = useState("");
  const [amount, setAmount] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<ContactMode | null>(null);
  const [buyer, setBuyer] = useState<SignedInBuyer | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [resumed, setResumed] = useState<ContactMode | null>(null);
  const resumeDone = useRef(false);
  const active = mode ?? resumed;
  const offer = active === "offer";
  // Kept across the trip to Google and back.
  const draftKey = `pc-stall-draft:${subdomain}:${item?.id || "stall"}`;

  function close() {
    sessionStorage.removeItem(draftKey);
    setSent(null);
    setError("");
    setConfirming(false);
    setResumed(null);
    onClose();
  }

  async function send(draft: Draft, signedIn: SignedInBuyer | null) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/stalls/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subdomain,
        itemId: item?.id,
        name: draft.name || signedIn?.name || "",
        message: draft.message,
        offer: draft.mode === "offer" ? draft.amount : undefined,
        website: draft.website,
      }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (res?.status === 401 && json.code === "sign_in") {
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
      setBuyer(null);
      return setConfirming(true);
    }
    setConfirming(false);
    if (!res?.ok) return setError(json.error || "Could not send. Check your connection and try again.");
    sessionStorage.removeItem(draftKey);
    setMessage("");
    setAmount("");
    setSent(draft.mode);
  }

  useEffect(() => {
    if (!active) return;
    let live = true;
    void fetchBuyer(subdomain).then((found) => live && setBuyer(found));
    return () => {
      live = false;
    };
  }, [active, subdomain]);

  // Back from Google: restore what was written and send it once.
  useEffect(() => {
    if (resumeDone.current || isPreview || isSample) return;
    resumeDone.current = true;
    const saved = sessionStorage.getItem(draftKey);
    if (!saved) return;
    let draft: Draft;
    try {
      draft = JSON.parse(saved) as Draft;
    } catch {
      return sessionStorage.removeItem(draftKey);
    }
    void fetchBuyer(subdomain).then((found) => {
      setName(draft.name);
      setMessage(draft.message);
      setAmount(draft.amount);
      setResumed(draft.mode);
      if (!found) return setConfirming(true);
      sessionStorage.removeItem(draftKey);
      setBuyer(found);
      void send(draft, found);
    });
    // Runs once, when the page first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!active) return;
    if (buyer && !buyer.name && !name.trim()) return setError("Add your name.");
    if (offer && item) {
      const problem = offerProblem(parseOfferPence(amount), poundsToPence(item.pricePounds));
      if (problem) return setError(problem);
    } else if (!message.trim()) return setError("Write your message.");
    if (isPreview || isSample) return setError("This is a preview, so nothing was sent.");
    void send({ mode: active, name: name.trim(), message, amount, website }, buyer);
  }

  async function notYou() {
    await fetch("/api/stalls/buyer/signout", { method: "POST" }).catch(() => null);
    setBuyer(null);
  }

  return (
    <ChatSheet
      open={active !== null}
      title={sent ? "Sent" : confirming ? "Confirm your email" : offer ? "Make an offer" : "Message seller"}
      onClose={close}
    >
      {sent ? (
        <div role="status">
          <p>
            Your {sent === "offer" ? "offer" : "message"} is on its way to {stallName}. We emailed a private chat link
            to {buyer?.email}. You get an email when the seller answers, and the chat is also under Buying, Messages in
            your account.
          </p>
          <p className="pc-chat-hint">
            No email? Check spam. If you turned stall emails off before, turn them back on from the link in an earlier
            stall email.
          </p>
          <button type="button" className="pc-chat-btn is-primary is-wide" onClick={close}>
            Done
          </button>
        </div>
      ) : confirming ? (
        <div>
          <p>Your {offer ? "offer" : "message"} is saved. Confirm your email and it sends.</p>
          <BuyerSignIn
            subdomain={subdomain}
            askName={!name.trim()}
            onSignedIn={(found) => {
              setBuyer(found);
              if (active) void send({ mode: active, name: name.trim() || found.name, message, amount, website }, found);
            }}
          />
          <button type="button" className="pc-chat-btn is-wide" onClick={() => setConfirming(false)}>
            Back to edit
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
          {buyer ? (
            <p className="pc-chat-hint">
              Sending as {buyer.email}.{" "}
              <button type="button" className="pc-chat-btn" onClick={() => void notYou()}>
                {/* A buyer only exists after a fetch in the browser, so window is there. */}
                {onStallOwnHost() ? "Sign out on this device" : "Not you?"}
              </button>
            </p>
          ) : null}
          {buyer && !buyer.name ? (
            <label className="pc-chat-field">
              <span>Your name</span>
              <input autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          ) : null}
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
