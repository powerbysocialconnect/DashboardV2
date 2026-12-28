/** The words of every stall email. Pure, so the screens, the tests and the previews share them. */
import type { EmailStoreBrand, StallEmailInput } from "../email/render";

export type StallEmailKind = "message" | "message_sent" | "offer" | "accepted" | "declined" | "countered";

export interface StallEmailFacts {
  kind: StallEmailKind;
  to: "buyer" | "seller";
  brand: EmailStoreBrand;
  buyerName: string;
  /** Null for a chat about the stall in general. */
  itemTitle: string | null;
  text?: string | null;
  /** Already formatted, all-in where the buyer reads it. */
  facts?: [string, string][];
  url: string;
  unsubscribeUrl: string;
  /** The stall is a store now, so our own lines say "store". */
  storeCheckout?: boolean;
}

export function stallEmailContent(input: StallEmailFacts): StallEmailInput {
  const stall = input.brand.name;
  const place = input.storeCheckout ? "store" : "stall";
  const item = input.itemTitle || `your ${place}`;
  const about = input.itemTitle ? ` about ${input.itemTitle}` : "";
  const seller = input.to === "seller";
  const from = seller ? input.buyerName : stall;

  const words: Record<StallEmailKind, { subject: string; headline: string; intro: string; button: string; note?: string }> = {
    message: {
      subject: `New message from ${from}${about}`,
      headline: "New message",
      intro: `${from} sent you a message${about}.`,
      button: "Read and reply",
    },
    message_sent: {
      subject: `Your chat with ${stall}${about}`,
      headline: `You messaged ${stall}`,
      intro: `Open your chat with the private link below, and keep this email. The link works for 90 days.`,
      button: "Open your chat",
    },
    offer: {
      subject: `New offer on ${item}`,
      headline: "You have an offer",
      intro: `${input.buyerName} made an offer on ${item}.`,
      button: "Answer the offer",
      note: "Offers wait for 48 hours.",
    },
    accepted: {
      subject: seller ? `${input.buyerName} accepted your price for ${item}` : `Offer accepted: ${item}`,
      headline: "Offer accepted",
      intro: seller ? `${input.buyerName} accepted your price.` : `${stall} accepted your offer.`,
      button: seller ? "Open the chat" : "Buy at this price",
      note: "The price is held for 24 hours. The item itself is not reserved until it is paid for.",
    },
    declined: {
      subject: `Offer declined: ${item}`,
      headline: "Offer declined",
      intro: seller ? `${input.buyerName} declined your price.` : `${stall} declined your offer.`,
      button: "Open the chat",
    },
    countered: {
      subject: `${stall} suggested another price for ${item}`,
      headline: "A new price for you",
      intro: `${stall} suggested a different price for ${item}.`,
      button: "See the price",
      note: "This price waits for 48 hours.",
    },
  };
  const w = words[input.kind];
  return {
    brand: input.brand,
    subject: w.subject.replace(/[\r\n]+/g, " ").slice(0, 150),
    preheader: w.intro,
    headline: w.headline,
    intro: w.intro,
    cta: { label: w.button, url: input.url },
    quote: input.text && input.kind !== "message_sent" ? { label: `From ${from}`, text: input.text } : null,
    facts: input.kind === "message_sent" ? undefined : input.facts,
    note: [w.note, `Pay only through the ${place} checkout. Never pay by bank transfer or a link sent in a chat.`]
      .filter(Boolean)
      .join(" "),
    unsubscribeUrl: input.unsubscribeUrl,
  };
}
