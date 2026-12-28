"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Clock, Flag, Send, Tag, X } from "lucide-react";
import type { ChatOffer, ChatView } from "@/lib/stalls/messaging";
import { MESSAGE_MAX_CHARS, REPORT_REASONS, offerProblem, parseOfferPence } from "@/lib/stalls/messageRules";
import { calculateSingleItemTotals, poundsToPence, stallPostageLabel } from "@/lib/stalls/pricing";
import { stallOfferPostageMajor } from "@/lib/stalls/shipping";
import { currencySymbol, formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { ChatSheet } from "./ChatSheet";
import "./chat.css";

/** Sends one action. Resolves to the words of a refusal, or null when it worked. */
export type ChatAct = (body: Record<string, unknown>) => Promise<string | null>;

const clockTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

const fullTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso)
  );

function dayKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  const yesterdayKey = `${y.getFullYear()}-${y.getMonth()}-${y.getDate()}`;
  const key = dayKey(iso);
  if (key === todayKey) return "Today";
  if (key === yesterdayKey) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(d);
}

const fullDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

/** The report reasons as a themed list instead of the browser's own menu. Keyboard: arrows, Home, End, Enter, Escape. */
function ReasonMenu({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const chosen = REPORT_REASONS.find(([key]) => key === value);

  useEffect(() => {
    if (open) list.current?.focus();
  }, [open]);

  function show() {
    setActive(Math.max(0, REPORT_REASONS.findIndex(([key]) => key === value)));
    setOpen(true);
  }

  function pick(index: number) {
    onChange(REPORT_REASONS[index][0]);
    setOpen(false);
    button.current?.focus();
  }

  function onListKey(event: KeyboardEvent<HTMLUListElement>) {
    const last = REPORT_REASONS.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(moves[event.key]);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(active);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div className="pc-chat-field pc-buy-menu">
      <span id={`${id}-label`}>{label}</span>
      <button
        ref={button}
        type="button"
        className="pc-buy-menu-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            show();
          }
        }}
      >
        <span id={`${id}-value`} className={chosen ? "" : "is-placeholder"}>
          {chosen ? chosen[1] : "Choose a reason"}
        </span>
        <ChevronDown aria-hidden="true" />
      </button>
      {open ? (
        <ul
          ref={list}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={`${id}-label`}
          aria-activedescendant={`${id}-${active}`}
          onKeyDown={onListKey}
          onBlur={() => setOpen(false)}
        >
          {REPORT_REASONS.map(([key, text], index) => (
            <li
              key={key}
              id={`${id}-${index}`}
              role="option"
              aria-selected={key === value}
              className={index === active ? "is-active" : undefined}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(index)}
            >
              {text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** The amount box of an offer, with what the buyer would pay shown as they type. */
export function OfferFields({
  value,
  onChange,
  itemPence,
  postageFor,
  digital = false,
  label = "Your offer",
  currency = "GBP",
  buyerProtection = true,
  look = "chat",
}: {
  value: string;
  onChange: (next: string) => void;
  itemPence: number;
  /** Postage in major units at the offered amount, which can reach the spend for free postage. */
  postageFor: (amountPence: number) => number;
  digital?: boolean;
  label?: string;
  /** The stall's currency (buyers pay in it). */
  currency?: StallCurrency;
  /** Admin switch for this stall. false: no fee in the sum. */
  buyerProtection?: boolean;
  /** "buying": the buyer account's line-by-line sum. */
  look?: "chat" | "buying";
}) {
  const pence = parseOfferPence(value);
  const postagePounds = pence ? postageFor(pence) : 0;
  const totals = pence ? calculateSingleItemTotals(pence / 100, postagePounds, currency, buyerProtection) : null;
  const money = (minor: number) => formatStallMoney(minor, currency);
  return (
    <>
      <label className="pc-chat-field">
        <span>{label}</span>
        <span className="pc-chat-money">
          <span aria-hidden="true">{currencySymbol(currency)}</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </span>
      </label>
      <p className="pc-chat-hint">Item price now {money(itemPence)}</p>
      {totals && pence < itemPence && look === "buying" ? (
        <dl className="pc-chat-sum is-lines" aria-live="polite">
          <div>
            <dt>Offer</dt>
            <dd>{money(totals.itemSubtotalPence)}</dd>
          </div>
          {buyerProtection ? (
            <div>
              <dt>Buyer Protection</dt>
              <dd>{money(totals.buyerProtectionPence)}</dd>
            </div>
          ) : null}
          {digital ? null : (
            <div>
              <dt>Postage</dt>
              <dd>{totals.postagePence > 0 ? money(totals.postagePence) : "Free"}</dd>
            </div>
          )}
          <div className="is-total">
            <dt>Total</dt>
            <dd>{money(totals.totalPence)}</dd>
          </div>
        </dl>
      ) : totals && pence < itemPence ? (
        <div className="pc-chat-sum" aria-live="polite">
          <strong>{money(totals.itemSubtotalPence + totals.buyerProtectionPence)}</strong>
          <span>
            {buyerProtection ? "incl. Buyer Protection " : ""}
            <b>{postagePounds > 0 ? "+ " : ""}{stallPostageLabel(postagePounds, digital, currency)}</b>
          </span>
          {buyerProtection ? (
            <span>
              Offer {money(totals.itemSubtotalPence)} and Buyer Protection {money(totals.buyerProtectionPence)}
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function OfferBadge({ state }: { state: ChatOffer["state"] }) {
  if (state === "accepted") {
    return (
      <span className="pc-chat-badge is-accepted">
        <Check aria-hidden="true" />
        Accepted
      </span>
    );
  }
  if (state === "declined") {
    return (
      <span className="pc-chat-badge is-declined">
        <X aria-hidden="true" />
        Declined
      </span>
    );
  }
  if (state === "pending") {
    return (
      <span className="pc-chat-badge is-pending">
        <Clock aria-hidden="true" />
        Awaiting reply
      </span>
    );
  }
  if (state === "countered") {
    return (
      <span className="pc-chat-badge is-countered">
        <Tag aria-hidden="true" />
        Countered
      </span>
    );
  }
  if (state === "used") {
    return (
      <span className="pc-chat-badge is-used">
        <Check aria-hidden="true" />
        Bought
      </span>
    );
  }
  return (
    <span className="pc-chat-badge is-expired">
      <Clock aria-hidden="true" />
      Expired
    </span>
  );
}

function OfferCard({
  offer,
  chat,
  role,
  busy,
  canMakeOffer,
  onAnswer,
  onCounter,
  onNewOffer,
  buyHref,
}: {
  offer: ChatOffer;
  chat: ChatView;
  role: "buyer" | "seller";
  busy: boolean;
  canMakeOffer: boolean;
  onAnswer: (answer: "accept" | "decline", offerId: string) => void;
  onCounter: (offer: ChatOffer) => void;
  onNewOffer: () => void;
  buyHref: string | null;
}) {
  const mine = offer.madeBy === role;
  const other = role === "buyer" ? chat.stallName : chat.buyerName;
  const postage = chat.item ? stallOfferPostageMajor(chat.item, offer.amountPence) : 0;
  const digital = chat.item?.digital === true;
  const plusPostage = digital ? "" : chat.item && postage === 0 ? ", with free postage" : ", plus postage";
  const money = (minor: number) => formatStallMoney(minor, chat.currency);
  const bpOn = chat.buyerProtection !== false;
  const eyebrow =
    role === "buyer"
      ? mine
        ? `Your offer${bpOn ? " · incl. Buyer Protection" : ""}`
        : `${chat.stallName} price${bpOn ? " · incl. Buyer Protection" : ""}`
      : mine
        ? "Your price · Item price"
        : `${chat.buyerName} offer · Item price`;

  const description = (() => {
    if (offer.state === "pending") {
      if (role === "buyer" && mine) return `${chat.stallName} can accept, decline or counter.`;
      return `Waiting for a reply until ${fullTime(offer.expiresAt)}.`;
    }
    if (offer.state === "accepted") {
      if (role === "buyer") {
        return `${chat.stallName} accepted your ${money(offer.allInPence)} offer. Held until ${fullTime(offer.expiresAt)}.`;
      }
      return `Accepted. The buyer pays ${money(offer.allInPence)}${bpOn ? " with Buyer Protection" : ""}${plusPostage}.`;
    }
    if (offer.state === "declined") {
      if (role === "buyer") return `${chat.stallName} declined this offer. You can send a new one.`;
      return "This offer was declined.";
    }
    if (offer.state === "countered") {
      return `${other} suggested another price.`;
    }
    if (offer.state === "used") {
      return "This item has been bought at this price.";
    }
    return "This offer ran out of time.";
  })();

  return (
    <article className={`pc-chat-offer is-${offer.state}`}>
      <div className="pc-chat-offer-top">
        <div>
          <div className="pc-chat-eyebrow">{eyebrow}</div>
          <strong className="pc-chat-offer-price">
            {money(role === "buyer" ? offer.allInPence : offer.amountPence)}
          </strong>
        </div>
        <OfferBadge state={offer.state} />
      </div>
      <p className="pc-chat-offer-detail">{description}</p>
      {role === "buyer" ? (
        <p className="pc-chat-offer-detail">
          Item price {money(offer.amountPence)} <b>{postage > 0 ? "+ " : "· "}{stallPostageLabel(postage, digital, chat.currency)}</b>
        </p>
      ) : offer.state === "pending" ? (
        <p className="pc-chat-offer-detail">
          Buyer pays {money(offer.allInPence)}
          {bpOn ? " with Buyer Protection" : ""}
          {plusPostage}.
        </p>
      ) : null}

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
          <ChevronRight className="pc-chat-ico" aria-hidden="true" />
          Continue to checkout
        </a>
      ) : null}

      {offer.state === "declined" && role === "buyer" && canMakeOffer ? (
        <button type="button" className="pc-chat-btn" disabled={busy} onClick={onNewOffer}>
          <Tag className="pc-chat-ico" aria-hidden="true" />
          Make another offer
        </button>
      ) : null}
    </article>
  );
}

const OFFER_TITLES: Record<ChatOffer["state"], string> = {
  pending: "Offer sent",
  accepted: "Offer accepted",
  declined: "Offer declined",
  countered: "Offer answered",
  used: "Bought at this price",
  expired: "Offer expired",
};

/** The offer as the buyer account shows it. Same states and same actions as OfferCard. */
function BuyingOfferCard({
  offer,
  chat,
  busy,
  canMakeOffer,
  onAnswer,
  onNewOffer,
  buyHref,
}: {
  offer: ChatOffer;
  chat: ChatView;
  busy: boolean;
  canMakeOffer: boolean;
  onAnswer: (answer: "accept" | "decline", offerId: string) => void;
  onNewOffer: () => void;
  buyHref: string | null;
}) {
  const money = (minor: number) => formatStallMoney(minor, chat.currency);
  const mine = offer.madeBy === "buyer";
  const postage = poundsToPence(chat.item ? stallOfferPostageMajor(chat.item, offer.amountPence) : 0);
  const fee = offer.allInPence - offer.amountPence;
  const showTotal = Boolean(chat.item) && (offer.state === "accepted" || (offer.state === "pending" && !mine));
  const extras = [
    chat.buyerProtection && fee > 0 ? `${money(fee)} Buyer Protection` : "",
    postage > 0 ? `${money(postage)} postage` : chat.item?.digital ? "no postage to pay" : "free postage",
  ].filter(Boolean);

  const note = {
    pending: mine ? "We’ll show the seller’s reply here." : `Answer by ${fullTime(offer.expiresAt)}.`,
    accepted: buyHref
      ? `Price held until ${fullTime(offer.expiresAt)}.`
      : chat.item?.sold
        ? "This item has now sold."
        : "",
    declined: "This offer is closed.",
    countered: mine ? `${chat.stallName} suggested another price.` : "You suggested another price.",
    used: "You bought this item at this price.",
    expired: "This offer ran out of time.",
  }[offer.state];

  return (
    <article className="pc-chat-offer">
      <h3>{offer.state === "pending" && !mine ? `New price from ${chat.stallName}` : OFFER_TITLES[offer.state]}</h3>
      <div className="pc-buy-offer-price">
        <strong>{money(offer.amountPence)}</strong>
        {showTotal ? <span>{money(offer.allInPence + postage)} total</span> : null}
      </div>
      <p>Item price{showTotal ? ` · ${extras.join(" + ")}` : ""}</p>
      {note ? <p>{note}</p> : null}
      {offer.canAnswer ? (
        <div className="pc-chat-offer-actions">
          <button type="button" className="pc-chat-btn is-primary" disabled={busy} onClick={() => onAnswer("accept", offer.id)}>
            Accept
          </button>
          <button type="button" className="pc-chat-btn" disabled={busy} onClick={() => onAnswer("decline", offer.id)}>
            Decline
          </button>
        </div>
      ) : null}
      {offer.state === "accepted" && buyHref ? (
        <a className="pc-chat-btn is-primary is-wide" href={buyHref}>
          Buy at this price
        </a>
      ) : null}
      {offer.state === "declined" && canMakeOffer ? (
        <button type="button" className="pc-chat-btn is-wide" disabled={busy} onClick={onNewOffer}>
          Make another offer
        </button>
      ) : null}
    </article>
  );
}

export function ChatThreadView({
  chat,
  role,
  act,
  buyHref = null,
  look = "chat",
  head = null,
  sendLabel,
}: {
  chat: ChatView;
  role: "buyer" | "seller";
  act: ChatAct;
  /** "buying" is the buyer account. */
  look?: "chat" | "buying";
  /** Buyer account only: the item and stall above the chat, with Make an offer beside them. */
  head?: ReactNode;
  /** Where the buyer pays an accepted price. */
  buyHref?: string | null;
  /** Seller dashboard: a words-only Send button instead of the paper-plane icon. */
  sendLabel?: string;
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
  const [sentNotice, setSentNotice] = useState(false);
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
    if (!message) return;
    if (await run({ action: "message", message })) {
      setText("");
      setSentNotice(true);
    }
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
  const canMakeOffer = role === "buyer" && chat.offersOn && !waiting;
  const latestOfferId = chat.offers.length ? chat.offers[chat.offers.length - 1].id : null;
  const other = role === "buyer" ? chat.stallName : chat.buyerName;

  const timeline = [
    ...chat.messages.map((message) => ({ at: message.at, message, offer: null })),
    ...chat.offers.map((offer) => ({ at: offer.at, message: null, offer })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  // Build rows with date dividers whenever the calendar day changes.
  const rows: Array<
    | { kind: "date"; key: string; label: string }
    | { kind: "message"; key: string; message: ChatView["messages"][number] }
    | { kind: "offer"; key: string; offer: ChatOffer }
  > = [];
  let lastDay = "";
  for (const entry of timeline) {
    const dk = dayKey(entry.at);
    if (dk !== lastDay) {
      lastDay = dk;
      rows.push({ kind: "date", key: `date-${dk}`, label: look === "buying" ? fullDay(entry.at) : dayLabel(entry.at) });
    }
    if (entry.message) rows.push({ kind: "message", key: entry.message.id, message: entry.message });
    if (entry.offer) rows.push({ kind: "offer", key: entry.offer.id, offer: entry.offer });
  }

  return (
    <div className="pc-chat">
      {look === "buying" ? (
        <header className="pc-buy-chat-head">
          {head}
          {canMakeOffer ? (
            <button type="button" className="pc-buy-btn pc-buy-chat-offer" onClick={() => open("offer")}>
              Make an offer
            </button>
          ) : null}
        </header>
      ) : null}
      <div className="pc-chat-flow">
        <ol className="pc-chat-list" aria-label={`Chat with ${other}`}>
          {rows.map((row) =>
            row.kind === "date" ? (
              <li key={row.key} className="pc-chat-date-rule">
                <span>{row.label}</span>
              </li>
            ) : row.kind === "message" ? (
              <li key={row.key} className={`pc-chat-line${row.message.from === role ? " is-mine" : ""}`}>
                <div className="pc-chat-msg">
                  <p>{row.message.text}</p>
                  <small>
                    {row.message.from === role ? "You" : other} ·{" "}
                    <time dateTime={row.message.at} aria-label={fullTime(row.message.at)}>
                      {clockTime(row.message.at)}
                    </time>
                  </small>
                </div>
              </li>
            ) : (
              <li key={row.key} className="pc-chat-offer-row">
                {look === "buying" ? (
                  <BuyingOfferCard
                    offer={row.offer}
                    chat={chat}
                    busy={busy}
                    canMakeOffer={canMakeOffer && row.offer.id === latestOfferId}
                    buyHref={buyHref}
                    onAnswer={(answer, offerId) => void run({ action: answer, offerId })}
                    onNewOffer={() => open("offer")}
                  />
                ) : (
                  <OfferCard
                    offer={row.offer}
                    chat={chat}
                    role={role}
                    busy={busy}
                    canMakeOffer={canMakeOffer && row.offer.id === latestOfferId}
                    buyHref={buyHref}
                    onAnswer={(answer, offerId) => void run({ action: answer, offerId })}
                    onCounter={(to) => {
                      setCounterTo(to);
                      open("counter");
                    }}
                    onNewOffer={() => open("offer")}
                  />
                )}
              </li>
            )
          )}
        </ol>

        {canMakeOffer && chat.offers.length === 0 && look !== "buying" ? (
          <div className="pc-chat-offer pc-chat-prompt-offer">
            <div className="pc-chat-offer-heading">
              <Tag aria-hidden="true" />
              <strong>Make an offer</strong>
            </div>
            <p className="pc-chat-offer-detail">
              {item ? `Suggest a price for ${item.title}.` : "Suggest a price for this item."}
            </p>
            <button type="button" className="pc-chat-btn is-primary" onClick={() => open("offer")}>
              <Tag className="pc-chat-ico" aria-hidden="true" />
              Make an offer
            </button>
          </div>
        ) : null}

        {sentNotice && look === "buying" ? (
          <p role="status" className="pc-buy-sr">
            Message sent
          </p>
        ) : sentNotice ? (
          <div role="status" className="pc-chat-confirm">
            <Check aria-hidden="true" />
            <span>
              <strong>Message sent</strong>
              <span>{other} will see it in this conversation.</span>
            </span>
            <button
              type="button"
              className="pc-chat-btn is-quiet pc-chat-icon"
              aria-label="Dismiss confirmation"
              onClick={() => setSentNotice(false)}
            >
              <X aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div ref={end} />
      </div>

      <p className="pc-chat-safety">
        <span>Pay only through the {chat.storeCheckout ? "store" : "stall"} checkout.</span>
        <button type="button" className="pc-chat-report" onClick={() => open("report")} disabled={reported}>
          {look === "buying" ? null : <Flag aria-hidden="true" />}
          {reported ? "Report sent" : "Report"}
        </button>
      </p>

      <div className="pc-chat-composer">
        {error && !sheet ? (
          <p className="pc-chat-error" role="alert">
            {error}
          </p>
        ) : null}
        <form onSubmit={send}>
          <textarea
            rows={1}
            maxLength={MESSAGE_MAX_CHARS}
            aria-label={`Message ${other}`}
            placeholder="Write a message..."
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {look === "buying" ? (
            <button type="submit" className="pc-buy-btn is-primary pc-buy-send" disabled={busy || !text.trim()}>
              Send
            </button>
          ) : (
            <button
              type="submit"
              className={sendLabel ? "pc-chat-btn is-primary pc-chat-send" : "pc-chat-icon is-primary"}
              aria-label={sendLabel ? undefined : "Send message"}
              disabled={busy || !text.trim()}
            >
              {sendLabel ?? <Send aria-hidden="true" />}
            </button>
          )}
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
            postageFor={(pence) => (item ? stallOfferPostageMajor(item, pence) : 0)}
            digital={item?.digital}
            label={sheet === "counter" ? "Your price" : "Your offer"}
            currency={chat.currency}
            buyerProtection={chat.buyerProtection !== false}
            look={look}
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
          {look === "buying" ? (
            <ReasonMenu label="What went wrong?" value={reason} onChange={setReason} />
          ) : (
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
          )}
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
