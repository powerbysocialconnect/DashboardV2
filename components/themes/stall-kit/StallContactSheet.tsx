"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { ChatSheet } from "@/components/stalls/chat/ChatSheet";
import { BuyIcon } from "@/components/stalls/buyer/BuyIcon";
import { BuyerSignIn, fetchBuyer, onStallOwnHost, type SignedInBuyer } from "@/components/stalls/chat/BuyerSignIn";
import { OfferFields } from "@/components/stalls/chat/ChatThreadView";
import { MESSAGE_MAX_CHARS, offerProblem, parseOfferPence } from "@/lib/stalls/messageRules";
import { calculateSingleItemTotals, poundsToPence } from "@/lib/stalls/pricing";
import { stallBagPostage } from "@/lib/stalls/shipping";
import { formatStallMoney, normalizeStallCurrency } from "@/lib/stalls/currencies";
import { buildBuyerPagesUrl } from "@/lib/stores/routing";
import { useStall } from "./StallContext";
import "@/components/stalls/chat/message-form.css";

export type ContactMode = "offer" | "message";
type Draft = { mode: ContactMode; name: string; message: string; amount: string; website: string; variantId?: string | null };

/** The buyer account lives on dashboard.<root>, while a stall can be on its own address. Only runs in the browser. */
function buyingUrl() {
  return buildBuyerPagesUrl("/buying/messages", window.location.host, {
    protocol: window.location.protocol,
  });
}

/**
 * "Message seller" and "Make an offer" on stall pages. The buyer writes first and confirms their email
 * second; the text is kept and then sent. A new buyer adds a name last. The server refuses anyone without a proven email.
 */
export function StallContactSheet({
  mode,
  onClose,
  item,
  onResume,
}: {
  mode: ContactMode | null;
  onClose: () => void;
  item?: {
    id: string;
    title: string;
    photos: string[];
    pricePounds: number;
    postagePounds: number;
    digital?: boolean;
    freePostage?: boolean;
    acceptOffers: boolean;
    stock: number;
    /** The Colour / Size picked on the page: the message or offer is about that one. */
    variantId?: string | null;
  };
  /** Back from signing in: show the variant the saved message was about. */
  onResume?: (variantId: string | null | undefined) => void;
}) {
  const { isPreview, isSample, name: stallName, stall, postage } = useStall();
  const { subdomain } = useStorefront();
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [amount, setAmount] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<ContactMode | null>(null);
  const [buyer, setBuyer] = useState<SignedInBuyer | null>(null);
  const [buyerChecked, setBuyerChecked] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [resumed, setResumed] = useState<ContactMode | null>(null);
  const [picked, setPicked] = useState<ContactMode | null>(null);
  // What was sent, for the last step: the fields are emptied by then.
  const [shown, setShown] = useState("");
  const [naming, setNaming] = useState(false);
  const [signStep, setSignStep] = useState<"email" | "code">("email");
  const resumeDone = useRef(false);
  const body = useRef<HTMLDivElement>(null);
  const opened = mode ?? resumed;
  const active = opened ? picked ?? opened : null;
  const offer = active === "offer";
  const needsAuthGate = !isPreview && !isSample && !buyer;
  const step = sent
    ? "sent"
    : naming
      ? "name"
      : confirming
        ? signStep
        : needsAuthGate
          ? buyerChecked
            ? "gate"
            : "checking"
          : "write";
  // Kept across the trip to Google and back.
  const draftKey = `pc-stall-draft:${subdomain}:${item?.id || "stall"}`;

  function close() {
    sessionStorage.removeItem(draftKey);
    setSent(null);
    setError("");
    setConfirming(false);
    setNaming(false);
    setPicked(null);
    setResumed(null);
    onClose();
  }

  function startSignIn() {
    setSignStep("email");
    setConfirming(true);
  }

  function openAuthFlow() {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    if (onStallOwnHost() && subdomain) {
      window.location.assign(
        `/api/stalls/buyer/handoff?${new URLSearchParams({ start: subdomain, next: returnTo })}`
      );
      return;
    }
    startSignIn();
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
        variantId: draft.variantId || undefined,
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
      setNaming(false);
      return startSignIn();
    }
    setConfirming(false);
    if (json.code === "name") {
      setNaming(true);
      return setError(naming ? json.error : "");
    }
    setNaming(false);
    if (!res?.ok) return setError(json.error || "Could not send. Check your connection and try again.");
    sessionStorage.removeItem(draftKey);
    const pence = draft.mode === "offer" ? parseOfferPence(draft.amount) : 0;
    setShown(pence ? `Offer ${formatStallMoney(pence, normalizeStallCurrency(stall?.currency))}` : draft.message);
    setMessage("");
    setAmount("");
    setSent(draft.mode);
  }

  useEffect(() => {
    if (!active) return;
    let live = true;
    setBuyerChecked(false);
    void fetchBuyer(subdomain).then((found) => {
      if (!live) return;
      setBuyer(found);
      setBuyerChecked(true);
    });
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
      onResume?.(draft.variantId);
      setResumed(draft.mode);
      if (!found) return startSignIn();
      setBuyer(found);
      // Keep the draft until it sends, so a reload on the name step still has it.
      if (!found.name && !draft.name) return setNaming(true);
      sessionStorage.removeItem(draftKey);
      void send(draft, found);
    });
    // Runs once, when the page first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Each step starts at its own field. The dialog opens first, then this runs.
  useEffect(() => {
    if (!active) return;
    body.current
      ?.querySelector<HTMLElement>(
        step === "gate"
          ? "button.pc-chat-btn.is-primary"
          : ".pc-chat-field input, .pc-chat-field textarea, a.pc-chat-btn"
      )
      ?.focus();
  }, [active, step]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!active) return;
    if (offer && item) {
      const problem = offerProblem(parseOfferPence(amount), poundsToPence(item.pricePounds));
      if (problem) return setError(problem);
    } else if (!message.trim()) return setError("Write your message.");
    if (isPreview || isSample) return setError("This is a preview, so nothing was sent.");
    if (buyer && !buyer.name && !name.trim()) {
      setError("");
      return setNaming(true);
    }
    void send({ mode: active, name: name.trim(), message, amount, website, variantId: item?.variantId }, buyer);
  }

  function submitName(event: FormEvent) {
    event.preventDefault();
    if (!active) return;
    if (!name.trim()) return setError("Add your name.");
    void send({ mode: active, name: name.trim(), message, amount, website, variantId: item?.variantId }, buyer);
  }

  async function notYou() {
    await fetch("/api/stalls/buyer/signout", { method: "POST" }).catch(() => null);
    setBuyer(null);
  }

  function pick(next: ContactMode) {
    setError("");
    setPicked(next);
  }

  const currency = normalizeStallCurrency(stall?.currency);
  const protection = stall?.buyerProtection !== false;
  const totals = item ? calculateSingleItemTotals(item.pricePounds, item.postagePounds, currency, protection) : null;
  const photo = item?.photos[0];
  const offerPence = parseOfferPence(amount);
  const canOffer = Boolean(item?.acceptOffers && item.stock > 0);

  const draft = (
    <div className="pc-msg-item is-draft">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" width={48} height={48} /> : null}
      <div>
        <h3>{item?.title || stallName}</h3>
        {offer && offerPence && !sent ? <p>Offer {formatStallMoney(offerPence, currency)}</p> : null}
        {sent ? <p>{shown}</p> : message.trim() ? <p>{message}</p> : null}
      </div>
      {sent ? null : (
        <button
          type="button"
          className="pc-msg-link"
          disabled={busy}
          onClick={() => {
            setConfirming(false);
            setNaming(false);
            setError("");
          }}
        >
          Edit
        </button>
      )}
    </div>
  );
  const problem = error ? (
    <p className="pc-chat-error" role="alert">
      {error}
    </p>
  ) : null;

  return (
    <ChatSheet
      className="pc-msg"
      open={active !== null}
      title={
        {
          sent: sent === "offer" ? "Offer sent" : "Message sent",
          name: "What’s your name?",
          email: "Sign in or sign up to send",
          code: "Check your email",
          checking: offer ? "Make an offer" : "Message seller",
          gate: offer ? "Sign in to make an offer" : "Sign in to message seller",
          write: offer ? "Make an offer" : "Message seller",
        }[step]
      }
      onClose={close}
    >
      <div ref={body}>
        {step === "checking" ? (
          <p className="pc-msg-text" role="status">
            One moment...
          </p>
        ) : step === "gate" ? (
          <div className="pc-msg-form">
            {item && totals ? (
              <div className="pc-msg-item">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo ? <img src={photo} alt="" width={48} height={48} /> : null}
                <div>
                  <h3>{item.title}</h3>
                  <p>
                    <strong>{formatStallMoney(totals.itemSubtotalPence + totals.buyerProtectionPence, currency)}</strong>
                    {protection ? <small>incl. Buyer Protection</small> : null}
                  </p>
                </div>
              </div>
            ) : null}
            <p className="pc-msg-text">
              Sign up or log in with a free account to {offer ? "make an offer to" : "message"} {stallName}. You’ll come right back to this page.
            </p>
            <button type="button" className="pc-chat-btn is-primary is-wide" onClick={openAuthFlow}>
              Sign up
            </button>
            <button type="button" className="pc-chat-btn is-wide" onClick={openAuthFlow}>
              Log in
            </button>
            <p className="pc-msg-legal">One account works on every stall.</p>
          </div>
        ) : step === "sent" ? (
          <>
            {draft}
            <div role="status">
              <p className="pc-msg-text">Find your conversation with {stallName} in Your buying.</p>
              <p className="pc-chat-hint">We also emailed a private chat link{buyer ? ` to ${buyer.email}` : ""}.</p>
            </div>
            <a className="pc-chat-btn is-wide pc-msg-open" href={buyingUrl()}>
              Open in Your buying
            </a>
          </>
        ) : step === "name" ? (
          <form className="pc-msg-form" onSubmit={submitName} noValidate>
            {draft}
            <p className="pc-msg-text">The seller will see this name with your {offer ? "offer" : "message"}.</p>
            <label className="pc-chat-field">
              <span>Name</span>
              <input autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            {problem}
            <button type="submit" className="pc-chat-btn is-primary is-wide" disabled={busy || !name.trim()}>
              {busy ? "Sending..." : "Save name and send"}
            </button>
          </form>
        ) : step === "write" ? (
          <form className="pc-msg-form" onSubmit={submit} noValidate>
            {item && totals ? (
              <div className="pc-msg-item">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo ? <img src={photo} alt="" width={48} height={48} /> : null}
                <div>
                  <h3>{item.title}</h3>
                  <p>
                    <strong>{formatStallMoney(totals.itemSubtotalPence + totals.buyerProtectionPence, currency)}</strong>
                    {protection ? <small>incl. Buyer Protection</small> : null}
                  </p>
                </div>
              </div>
            ) : null}
            {offer && item ? (
              <OfferFields
                value={amount}
                onChange={setAmount}
                itemPence={poundsToPence(item.pricePounds)}
                postageFor={(pence) =>
                  stallBagPostage([{ ...item, pricePounds: pence / 100, quantity: 1 }], postage ?? stall?.shipping, 0, currency).postageMinor / 100
                }
                digital={item.digital}
                currency={currency}
                buyerProtection={protection}
              />
            ) : null}
            <label className="pc-chat-field">
              <span>{offer ? "Message (optional)" : "Your message"}</span>
              <textarea rows={2} maxLength={MESSAGE_MAX_CHARS} value={message} onChange={(e) => setMessage(e.target.value)} />
            </label>
            <label className="pc-chat-trap" aria-hidden="true">
              Website
              <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
            {canOffer && mode !== "offer" ? (
              <button type="button" className="pc-chat-btn is-wide" onClick={() => pick(offer ? "message" : "offer")}>
                <BuyIcon name={offer ? "chat" : "tag"} size={16} />
                {offer ? "Send a message instead" : "Make an offer"}
              </button>
            ) : null}
            {offer ? (
              <p className="pc-chat-hint">
                An offer waits 48 hours. An accepted price is held for 24 hours, but the item is not reserved until paid.
              </p>
            ) : null}
            <p className="pc-msg-text">
              {buyer ? (
                <>
                  Sending as {buyer.email}.{" "}
                  <button type="button" className="pc-msg-link" onClick={() => void notYou()}>
                    {/* A buyer only exists after a fetch in the browser, so window is there. */}
                    {onStallOwnHost() ? "Sign out" : "Not you?"}
                  </button>
                </>
              ) : (
                `You’ll need a free account to send your ${offer ? "offer" : "message"}.`
              )}
            </p>
            {problem}
            <div className="pc-msg-action">
              <button type="submit" className="pc-chat-btn is-primary is-wide" disabled={busy}>
                <Send size={16} aria-hidden="true" />
                {busy ? "Sending..." : offer ? "Send offer" : "Send message"}
              </button>
            </div>
          </form>
        ) : (
          <>
            {draft}
            {busy ? (
              <p className="pc-msg-text" role="status">
                Sending...
              </p>
            ) : (
              <BuyerSignIn
                subdomain={subdomain}
                submitLabel={message.trim() || amount.trim() ? "Verify and send" : "Verify and continue"}
                onStep={setSignStep}
                onSignedIn={(found) => {
                  setBuyer(found);
                  setBuyerChecked(true);
                  if (!active) return;
                  if (!message.trim() && !amount.trim()) {
                    setConfirming(false);
                    setError("");
                    return;
                  }
                  const known = name.trim() || found.name;
                  if (!known) {
                    // Saved so a reload on the name step keeps what was written; cleared once it sends.
                    sessionStorage.setItem(draftKey, JSON.stringify({ mode: active, name: "", message, amount, website, variantId: item?.variantId }));
                    return setNaming(true);
                  }
                  void send({ mode: active, name: known, message, amount, website, variantId: item?.variantId }, found);
                }}
              />
            )}
            {step === "email" ? (
              <>
                <p className="pc-msg-legal">
                  By continuing, you agree to the{" "}
                  <a className="pc-msg-link" href="https://pixeocommerce.com/terms" target="_blank" rel="noreferrer">
                    Terms
                  </a>{" "}
                  and{" "}
                  <a className="pc-msg-link" href="https://pixeocommerce.com/privacy" target="_blank" rel="noreferrer">
                    Privacy Policy
                  </a>
                  .
                </p>
                <p className="pc-msg-legal">One account works on every stall.</p>
              </>
            ) : null}
          </>
        )}
      </div>
    </ChatSheet>
  );
}
