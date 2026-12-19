"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Flag, Send, Tag } from "lucide-react";
import type { ChatOffer, ChatView } from "@/lib/stalls/messaging";
import { MESSAGE_MAX_CHARS, REPORT_REASONS, offerProblem, parseOfferPence } from "@/lib/stalls/messageRules";
import { calculateSingleItemTotals, formatGBP, poundsToPence, stallPostageLabel } from "@/lib/stalls/pricing";
import { ChatSheet } from "./ChatSheet";
import "./chat.css";

/** Sends one action. Resolves to the words of a refusal, or null when it worked. */
export type ChatAct = (body: Record<string, unknown>) => Promise<string | null>;

const time = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso)
  );

/** The amount box of an offer, with what the buyer would pay shown as they type. */
export function OfferFields({
  value,
  onChange,
  itemPence,
  postagePounds,
  label = "Your offer",
}: {
  value: string;
  onChange: (next: string) => void;
  itemPence: number;
  postagePounds: number;
  label?: string;
}) {
  const pence = parseOfferPence(value);
  const totals = pence ? calculateSingleItemTotals(pence / 100, postagePounds) : null;
  return (
    <>
      <label className="pc-chat-field">
        <span>{label}</span>
        <span className="pc-chat-money">
          <span aria-hidden="true">£</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </span>
      </label>
      <p className="pc-chat-hint">Item price now {formatGBP(itemPence)}</p>
      {totals && pence < itemPence ? (
        <div className="pc-chat-sum" aria-live="polite">
          <strong>{formatGBP(totals.itemSubtotalPence + totals.buyerProtectionPence)}</strong>
          <span>
            incl. Buyer Protection <b>+ {stallPostageLabel(postagePounds, false)}</b>
          </span>
          <span>
            Offer {formatGBP(totals.itemSubtotalPence)} and Buyer Protection {formatGBP(totals.buyerProtectionPence)}
          </span>
        </div>
      ) : null}
    </>
  );
}

const STATE_WORDS: Record<ChatOffer["state"], string> = {
  pending: "Waiting for an answer",
  accepted: "Accepted",
  declined: "Declined",
  countered: "Another price suggested",
  expired: "Ran out of time",
  used: "Bought",
};

function OfferCard({
  offer,
  chat,
  role,
  busy,
  onAnswer,
  onCounter,
  buyHref,
}: {
  offer: ChatOffer;
  chat: ChatView;
  role: "buyer" | "seller";
  busy: boolean;
  onAnswer: (answer: "accept" | "decline", offerId: string) => void;
  onCounter: (offer: ChatOffer) => void;
  buyHref: string | null;
}) {
  const mine = offer.madeBy === role;
  const who = mine ? "You" : offer.madeBy === "seller" ? chat.stallName : chat.buyerName;
  const postage = chat.item?.postagePounds ?? 0;
  return (
    <article className={`pc-chat-offer is-${offer.state}`}>
      <p className="pc-chat-offer-kind">
        <Tag aria-hidden="true" />
        {offer.madeBy === "seller" ? `${who} suggested a price` : `${who} made an offer`}
      </p>
      <p className="pc-chat-offer-price">{formatGBP(role === "buyer" ? offer.allInPence : offer.amountPence)}</p>
      <p className="pc-chat-offer-detail">
        {role === "buyer" ? (
          <>
            incl. Buyer Protection <b>+ {stallPostageLabel(postage, false)}</b>. Item price {formatGBP(offer.amountPence)}
          </>
        ) : (
          <>Item price. The buyer pays {formatGBP(offer.allInPence)} with Buyer Protection, plus postage.</>
        )}
      </p>
      <p className="pc-chat-offer-state">
        {STATE_WORDS[offer.state]}
        {offer.state === "pending" || offer.state === "accepted" ? ` · until ${time(offer.expiresAt)}` : ""}
      </p>
      {offer.canAnswer ? (
        <div className="pc-chat-offer-actions">
          <button type="button" className="pc-chat-btn is-primary" disabled={busy} onClick={() => onAnswer("accept", offer.id)}>
            Accept
          </button>
          {role === "seller" ? (
            <button type="button" className="pc-chat-btn" disabled={busy} onClick={() => onCounter(offer)}>
              Counter
            </button>
          ) : null}
          <button type="button" className="pc-chat-btn" disabled={busy} onClick={() => onAnswer("decline", offer.id)}>
            Decline
          </button>
        </div>
      ) : null}
      {offer.state === "accepted" && buyHref ? (
        <a className="pc-chat-btn is-primary" href={buyHref}>
          Buy at {formatGBP(offer.allInPence)}
        </a>
      ) : null}
    </article>
  );
}

export function ChatThreadView({
  chat,
  role,
  act,
  buyHref = null,
}: {
  chat: ChatView;
  role: "buyer" | "seller";
  act: ChatAct;
  /** Where the buyer pays an accepted price. */
  buyHref?: string | null;
}) {
  const [text, setText] = useState("");
  const [amount, setAmount] = useState("");
  const [sheet, setSheet] = useState<"offer" | "counter" | "report" | null>(null);
  const [counterTo, setCounterTo] = useState<ChatOffer | null>(null);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reported, setReported] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const item = chat.item;
  const itemPence = item ? poundsToPence(item.pricePounds) : 0;

  const count = chat.messages.length + chat.offers.length;
  const seen = useRef(0);
  useEffect(() => {
    if (seen.current && count > seen.current) end.current?.scrollIntoView({ block: "end" });
    seen.current = count;
  }, [count]);

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    const problem = await act(body);
    setBusy(false);
    if (problem) setError(problem);
    return !problem;
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const message = text.trim();
    if (message && (await run({ action: "message", message }))) setText("");
  }

  function open(next: "offer" | "counter" | "report") {
    setError("");
    setAmount("");
    setSheet(next);
  }

  async function sendAmount(event: FormEvent) {
    event.preventDefault();
    const problem = offerProblem(parseOfferPence(amount), itemPence);
    if (problem) return setError(problem);
    const body =
      sheet === "counter" ? { action: "counter", offerId: counterTo?.id, amount } : { action: "offer", amount };
    if (await run(body)) setSheet(null);
  }

  async function sendReport(event: FormEvent) {
    event.preventDefault();
    if (!reason) return setError("Choose what went wrong.");
    if (await run({ action: "report", reason, details })) {
      setReported(true);
      setSheet(null);
    }
  }

  const waiting = chat.offers.some((o) => o.state === "pending" || o.state === "accepted");
  const timeline = [
    ...chat.messages.map((message) => ({ at: message.at, message, offer: null })),
    ...chat.offers.map((offer) => ({ at: offer.at, message: null, offer })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const other = role === "buyer" ? chat.stallName : chat.buyerName;

  return (
    <div className="pc-chat">
      <ol className="pc-chat-list" aria-label={`Chat with ${other}`}>
        {timeline.map(({ message, offer }) =>
          message ? (
            <li key={message.id} className={`pc-chat-line${message.from === role ? " is-mine" : ""}`}>
              <p>{message.text}</p>
              <span>
                {message.from === role ? "You" : other} · {time(message.at)}
              </span>
            </li>
          ) : offer ? (
            <li key={offer.id} className={`pc-chat-line${offer.madeBy === role ? " is-mine" : ""}`}>
              <OfferCard
                offer={offer}
                chat={chat}
                role={role}
                busy={busy}
                buyHref={buyHref}
                onAnswer={(answer, offerId) => void run({ action: answer, offerId })}
                onCounter={(to) => {
                  setCounterTo(to);
                  open("counter");
                }}
              />
            </li>
          ) : null
        )}
      </ol>

      <p className="pc-chat-safety">
        Pay only through the stall checkout.
        <button type="button" className="pc-chat-report" onClick={() => open("report")} disabled={reported}>
          <Flag aria-hidden="true" />
          {reported ? "Report sent" : "Report"}
        </button>
      </p>
      <div ref={end} />

      <div className="pc-chat-composer">
        {error && !sheet ? (
          <p className="pc-chat-error" role="alert">
            {error}
          </p>
        ) : null}
        <form onSubmit={send}>
          {role === "buyer" && chat.offersOn && !waiting ? (
            <button type="button" className="pc-chat-icon" aria-label="Make an offer" onClick={() => open("offer")}>
              <Tag aria-hidden="true" />
            </button>
          ) : null}
          <textarea
            rows={1}
            maxLength={MESSAGE_MAX_CHARS}
            aria-label={`Message ${other}`}
            placeholder="Write a message"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" className="pc-chat-icon is-primary" aria-label="Send message" disabled={busy || !text.trim()}>
            <Send aria-hidden="true" />
          </button>
        </form>
      </div>

      <ChatSheet
        open={sheet === "offer" || sheet === "counter"}
        title={sheet === "counter" ? "Suggest a price" : "Make an offer"}
        onClose={() => setSheet(null)}
      >
        <form onSubmit={sendAmount} noValidate>
          <OfferFields
            value={amount}
            onChange={setAmount}
            itemPence={itemPence}
            postagePounds={item?.postagePounds ?? 0}
            label={sheet === "counter" ? "Your price" : "Your offer"}
          />
          {error ? (
            <p className="pc-chat-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="pc-chat-btn is-primary is-wide" disabled={busy}>
            {sheet === "counter" ? "Send price" : "Send offer"}
          </button>
          <p className="pc-chat-hint">
            An offer waits 48 hours. An accepted price is held for 24 hours, but the item is not reserved until paid.
          </p>
        </form>
      </ChatSheet>

      <ChatSheet open={sheet === "report"} title="Report this chat" onClose={() => setSheet(null)}>
        <form onSubmit={sendReport} noValidate>
          <label className="pc-chat-field">
            <span>What went wrong?</span>
            <select value={reason} onChange={(event) => setReason(event.target.value)}>
              <option value="">Choose a reason</option>
              {REPORT_REASONS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="pc-chat-field">
            <span>Anything else (optional)</span>
            <textarea rows={3} maxLength={MESSAGE_MAX_CHARS} value={details} onChange={(e) => setDetails(e.target.value)} />
          </label>
          {error ? (
            <p className="pc-chat-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="pc-chat-btn is-primary is-wide" disabled={busy}>
            Send report
          </button>
        </form>
      </ChatSheet>
    </div>
  );
}
