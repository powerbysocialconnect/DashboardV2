/** Rules for stall messages and offers. Pure, so the server, the screens and the tests share them. */
export const MESSAGE_MAX_CHARS = 2000;
export const PENDING_OFFER_HOURS = 48;
export const ACCEPTED_OFFER_HOURS = 24;
export const OFFER_MIN_PENCE = 100;

/** Per buyer (email) at one stall. */
export const BUYER_MESSAGE_LIMIT = { max: 10, minutes: 10 };
export const BUYER_OFFER_LIMIT = { max: 5, minutes: 24 * 60 };
export const BUYER_NEW_THREAD_LIMIT = { max: 5, minutes: 60 };

export const REPORT_REASONS = [
  ["not_received", "Item not received"],
  ["not_as_described", "Not as described"],
  ["fake", "Fake item"],
  ["scam", "Scam or asked to pay elsewhere"],
  ["offensive", "Offensive messages"],
  ["other", "Something else"],
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number][0];
export const isReportReason = (value: unknown): value is ReportReason =>
  REPORT_REASONS.some(([key]) => key === value);

const COMMON_TLDS = "com|net|org|co|uk|io|me|ly|gg|shop|store|info|biz|app|xyz|link|ru|cn|top|site|online|club|click|ws|to|cc|tk";
const LINK = /(https?:\/\/|www\.|(?:^|[^\p{L}\p{N}-])[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(?![\p{L}\p{N}]))/iu;
/**
 * A web address in any of the usual spellings: zero-width and look-alike characters are removed first, and
 * "dot", "(dot)" and "[.]" count as a full stop. Any word.word that ends in two or more letters is treated as
 * an address, so it is better to over-block than let a phishing link through.
 */
export function containsLink(value: string): boolean {
  const text = value
    .normalize("NFKC")
    .replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, "")
    .replace(/\s*[[({]\s*(?:\.|dot)\s*[\])}]\s*/gi, ".")
    .replace(new RegExp(`\\s+dot\\s+(?=(?:${COMMON_TLDS})\\b)`, "gi"), ".");
  return LINK.test(text);
}

export const cleanMessage = (value: unknown) =>
  typeof value === "string" ? value.replace(/\r\n/g, "\n").trim().slice(0, MESSAGE_MAX_CHARS) : "";

export const cleanEmail = (value: unknown) => {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= 160 && /^[^\s@<>"'(),;:?&]+@[^\s@<>"'(),;:?&]+\.[^\s@<>"'(),;:?&]+$/.test(email) ? email : "";
};

/** "24", "24.5", "£24.50", "$24.50" or "€24,50" to minor units (pence or cents); 0 when it is not a plain amount of money. */
export function parseOfferPence(value: unknown): number {
  const text = String(value ?? "").trim().replace(/^[£$€]\s*/, "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(text)) return 0;
  return Math.round(Number(text) * 100);
}

/** An offer has to be a real saving, and at least 1.00 in the stall's currency. Returns the reason it is not allowed. */
export function offerProblem(amountPence: number, itemPricePence: number): string | null {
  if (!amountPence) return "Enter your offer as an amount, for example 24.50.";
  if (amountPence < OFFER_MIN_PENCE) return "Offers start at 1.00.";
  if (amountPence >= itemPricePence) return "Your offer needs to be lower than the item price.";
  return null;
}

export type OfferStatus = "pending" | "accepted" | "declined" | "countered" | "reserved" | "used" | "expired";
export interface OfferRow {
  id: string;
  thread_id: string;
  product_id: string;
  /** The Colour / Size the offer is for, when the item has them. */
  variant_id?: string | null;
  amount_pence: number;
  made_by: "buyer" | "seller";
  status: OfferStatus;
  expires_at: string;
  created_at: string;
  responded_at: string | null;
}
/** What buyers and sellers see: a reserved offer (checkout started) still reads as accepted. */
export type OfferState = Exclude<OfferStatus, "reserved">;

export const offerState = (offer: Pick<OfferRow, "status" | "expires_at">, now = Date.now()): OfferState =>
  offer.status === "reserved"
    ? "accepted"
    :  (offer.status === "pending" || offer.status === "accepted") && Date.parse(offer.expires_at) <= now
    ? "expired"
    : offer.status;

/** Only the other side can answer an offer, and only while it is waiting. */
export const canAnswerOffer = (offer: OfferRow, role: "buyer" | "seller", now = Date.now()) =>
  offerState(offer, now) === "pending" && offer.made_by !== role;

export const hoursFrom = (hours: number, now = Date.now()) => new Date(now + hours * 3_600_000).toISOString();
