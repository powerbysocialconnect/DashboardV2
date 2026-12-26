/**
 * PixeoCommerce Stalls — Pure Payout Window, Token Hashing, Digital Path & EU Withdrawal Rules
 * (Zero Stripe/DB imports so client/unit tests can import safely.)
 */

import crypto from "crypto";
import { isEuCountry } from "./currencies";
import {
  canReleaseEarlyOnBuyerConfirm,
  DIGITAL_HOLD_DAYS,
  normalizeEarlyPayoutPolicy,
  STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES,
  TRACKED_AUTO_RELEASE_DAYS,
  UNTRACKED_AUTO_RELEASE_DAYS,
  type ShippingSpeed,
  type StallEarlyPayoutPolicy,
} from "./shipping";

export {
  canReleaseEarlyOnBuyerConfirm,
  DIGITAL_HOLD_DAYS,
  normalizeEarlyPayoutPolicy,
  STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES,
  type StallEarlyPayoutPolicy,
};
export const EU_WITHDRAWAL_WINDOW_DAYS = 14;
export const DEFAULT_TRACKED_MAX_DELIVERY_DAYS = 5;
export const STALL_DIGITAL_BUCKET = "stall-digital" as const;

export function generateBuyerAccessToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/**
 * Deterministic HMAC-based buyer order token derived from orderId and a server secret.
 * Allows transactional emails (receipt, posted, refunded) to link to `/stall-order/<id>?token=...`
 * without ever storing the raw token in the DB, Stripe metadata, or logs. Only its SHA-256 hash
 * is stored in `stall_order_tokens`, and email callers verify the derived token against that hash.
 */
export function deriveOrderBuyerToken(orderId: string, secret?: string): string | null {
  const key = (secret ?? process.env.STALL_ORDER_TOKEN_SECRET ?? process.env.STALL_CHAT_SECRET ?? "").trim();
  if (!orderId || key.length < 16) return null;
  return crypto
    .createHmac("sha256", key)
    .update(`stall-order-token:${orderId}`, "utf8")
    .digest("base64url");
}

export function hashBuyerAccessToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function verifyBuyerAccessTokenHash(rawToken: string, expectedHash: string): boolean {
  if (!rawToken || !expectedHash || !/^[0-9a-f]{64}$/i.test(expectedHash)) return false;
  const actualBuf = Buffer.from(hashBuyerAccessToken(rawToken), "hex");
  const expectedBuf = Buffer.from(expectedHash.toLowerCase(), "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/** Admin close/pause guard: B4a's helper is the single source of truth. */
export { isStallBlocked } from "./moderation";

/**
 * Matches Orion's B4a store-level payout freeze flag.
 */
export function isStorePayoutsFrozen(
  store: { payouts_frozen?: boolean | null } | null | undefined
): boolean {
  return Boolean(store?.payouts_frozen);
}

export function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Add UTC working days (Mon-Fri), preserving the exact UTC time of day. The day of posting is not counted:
 * Mon + 1 = Tue, Fri + 1 = Mon, Sat + 1 = Mon, Sun + 1 = Mon.
 * Bank holidays are intentionally not excluded; this small gap is accepted.
 */
export function addWorkingDaysUtc(base: Date, workingDays: number): Date {
  const count = Math.max(0, Math.round(workingDays));
  let ms = base.getTime();
  let remaining = count;
  while (remaining > 0) {
    ms += 24 * 60 * 60 * 1000;
    const dow = new Date(ms).getUTCDay();
    if (dow !== 0 && dow !== 6) remaining -= 1;
  }
  return new Date(ms);
}

const WORD_NUMS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  couple: 2,
};

const TENS_WORDS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
};

function parseQtyToken(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.trim().toLowerCase().replace(/^a\s+/, "").replace(/\s+of$/, "").trim();
  if (/^\d+$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  return WORD_NUMS[cleaned] ?? 0;
}

/**
 * Extract the maximum expected delivery working days from a carrier service label like
 * "2–3 working days", "two weeks", "a fortnight", "next working day", or "1 month".
 * - Empty/whitespace/null falls back to 2 (Express) or 5 (Standard).
 * - Non-empty text with no readable time falls back to 10 working days (Express and Standard).
 * - Units: days x1, weeks/wks x5, fortnights x10, months/mths/mo = 30-day cap.
 * - Always capped at 30 working days.
 */
export function parseMaxDeliveryDays(
  daysLabel: string | null | undefined,
  speed?: ShippingSpeed | string | null
): number {
  if (typeof daysLabel !== "string" || !daysLabel.trim()) {
    return speed === "Express" ? 2 : DEFAULT_TRACKED_MAX_DELIVERY_DAYS;
  }

  // Strip ordinals like "1st", "2nd" and carrier service names like "Tracked 24/48", "Tracked 24 or 48",
  // "Royal Mail 48", "DPD 24", "Express 24/48", "Parcelforce 24/48" (unless followed by an explicit unit,
  // with any single describing word such as working/business/full/calendar/consecutive in between).
  const noFollowingUnit =
    "(?!\\s*(?:(?:working|business|full|calendar|consecutive)\\s+)?(?:months?|mths?|mo|fortnights?|weeks?|wks?|days?|hours?|hrs?|h)\\b)";
  const noFollowingUnitAnyWord =
    "(?!\\s*(?:[a-z]+\\s+)?(?:months?|mths?|mo|fortnights?|weeks?|wks?|days?|hours?|hrs?|h)\\b)";
  const carrierServiceRe = new RegExp(
    `\\b(?:royal\\s+mail|tracked|express|parcelforce|dpd|evri|hermes|yodel|ups|fedex|dhl|apc|dx|tnt)\\s*(?:24|48)(?:\\s*(?:[-–—/]|or)\\s*(?:24|48))?\\b${noFollowingUnitAnyWord}`,
    "g"
  );
  let text = daysLabel
    .trim()
    .toLowerCase()
    .replace(/\b\d+(?:st|nd|rd|th)\b/g, " ")
    .replace(carrierServiceRe, " ");
  // Convert compound tens ("twenty-one", "twenty one", "thirty") before scanning single words.
  text = text.replace(
    /\b(twenty|thirty|forty|fifty)(?:[\s-]+(one|two|three|four|five|six|seven|eight|nine))?\b/g,
    (_, tens: string, ones?: string) => String(TENS_WORDS[tens] + (ones ? WORD_NUMS[ones] : 0))
  );

  let best = 0;

  // Special readable idioms (word-bounded so words inside other words never match).
  // Never apply day/week "maybe/or/up to" idioms when the second number has its own explicit unit.
  if (/\b(?:next\s+(?:(?:working|business)\s+)?day|same\s+day)\b(?!\s*(?:dispatch(?:ed)?|post(?:ing|ed)?|ship(?:ping|ped)?))/.test(text)) {
    best = Math.max(best, 1);
  }
  const dayMaybeRe = new RegExp(
    `\\b(?:(?:working|business|full|calendar|consecutive)\\s+)?day(?:[\\s,]+(?:or(?:\\s+maybe)?|maybe|perhaps|possibly|up\\s+to))\\s+(\\d+|two|three|four|five|six|seven|eight|nine|ten)\\b${noFollowingUnit}`,
    "g"
  );
  for (const match of text.matchAll(dayMaybeRe)) {
    const n = parseQtyToken(match[1]);
    if (n > best) best = n;
  }
  const weekMaybeRe = new RegExp(
    `\\b(?:(?:working|business|full|calendar|consecutive)\\s+)?week(?:[\\s,]+(?:or(?:\\s+maybe)?|maybe|perhaps|possibly|up\\s+to))\\s+(\\d+|two|three|four|five|six)\\b${noFollowingUnit}`,
    "g"
  );
  for (const match of text.matchAll(weekMaybeRe)) {
    const n = parseQtyToken(match[1]);
    if (n > 0) best = Math.max(best, n * 5);
  }
  if (/\b(?:few|several)\s+(?:(?:working|business|full|calendar|consecutive)\s+)?(?:weeks?|wks?)\b/.test(text)) {
    best = Math.max(best, 15);
  }

  // Pass 1: numeric or word quantity (optional range) + explicit unit (including hours and "/" ranges).
  const qty =
    "(?:\\d+|a\\s+couple(?:\\s+of)?|couple(?:\\s+of)?|nineteen|eighteen|seventeen|sixteen|fifteen|fourteen|thirteen|twelve|eleven|ten|nine|eight|seven|six|five|four|three|two|one|an|a)";
  const withUnitRe = new RegExp(
    `\\b(${qty})(?:\\s*(?:[-–—/]|to|or)\\s*(${qty}))?\\s*(?:\\+|[-–—])?\\s*(?:(?:working|business|full|calendar|consecutive)\\s+)?(months?|mths?|mo|fortnights?|weeks?|wks?|days?|hours?|hrs?|h)\\b`,
    "g"
  );

  for (const match of text.matchAll(withUnitRe)) {
    const maxNum = Math.max(parseQtyToken(match[1]), parseQtyToken(match[2]));
    if (maxNum <= 0) continue;
    const unit = match[3] || "";
    let days: number;
    if (/^(?:months?|mths?|mo)$/.test(unit)) {
      days = 30;
    } else if (/^fortnights?$/.test(unit)) {
      days = maxNum * 10;
    } else if (/^(?:weeks?|wks?)$/.test(unit)) {
      days = maxNum * 5;
    } else if (/^(?:hours?|hrs?|h)$/.test(unit)) {
      days = Math.max(1, Math.ceil(maxNum / 24));
    } else {
      days = maxNum;
    }
    if (days > best) best = days;
  }

  // Pass 2: check bare positive digits without an explicit unit (e.g. "Posted next day, takes 5-7"),
  // stripping already-parsed unit expressions so "24 hours" / "48 hours" are never re-read as 24/48 days.
  const bareText = text.replace(withUnitRe, " ");
  const bareRe = /(?:^|[\s(\[,/–—-])(\d+)(?:\s*(?:[-–—]|to)\s*(\d+))?(?=$|[\s)\],/.+–—-])/g;
  for (const match of bareText.matchAll(bareRe)) {
    const n1 = Number(match[1]);
    const n2 = match[2] !== undefined ? Number(match[2]) : 0;
    const maxNum = Math.max(Number.isFinite(n1) && n1 > 0 ? n1 : 0, Number.isFinite(n2) && n2 > 0 ? n2 : 0);
    if (maxNum > best) best = maxNum;
  }

  if (best <= 0) {
    // Non-empty free text with no readable time (e.g. "ask me", "1st class"): conservative 10 working days.
    return 10;
  }

  const capped = Math.min(30, best);
  if (capped >= 10) {
    return capped;
  }

  // Unified days + hours caution gate: result < 10 is allowed ONLY when at least one clause with a time
  // is trusted (clean after removing times, delivery words, neutral words, and punctuation, AND either
  // has a delivery word or every other clause is clean or has its own time).
  const joinedForClauses = text.replace(
    /,\s*(?=(?:or(?:\s+maybe)?|maybe|perhaps|possibly|up\s+to)\b)/g,
    " "
  );
  const rawClauses = joinedForClauses
    .split(/[,;.()|!&]+|(?<!\d)\s+[-–—]\s+|\s+[-–—]\s+(?!\d)/)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);

  const deliveryWordRe =
    /\b(?:deliver(?:y|ed|s|ing)?|arriv(?:e|es|ed|al|ing)?|with\s+you)\b/g;
  const nextDayDeliveryRe =
    /\b(?:next\s+(?:(?:working|business)\s+)?day\s+delivery|delivery\s+next\s+(?:(?:working|business)\s+)?day)\b/;
  const forNextDayDeliveryRe =
    /\bfor\s+(?:next\s+(?:(?:working|business)\s+)?day\s+delivery|delivery\s+next\s+(?:(?:working|business)\s+)?day)\b/;
  const dispatchSuffixInDeliveryRe =
    /\b(?:of|after|from)\s+(?:dispatch(?:ed)?|despatch(?:ed)?|post(?:ing|ed)?)\b/g;
  const nextOrSameDayIdiomRe =
    /\b(?:next\s+(?:(?:working|business)\s+)?day|same\s+day)\b/g;
  const fewWeeksIdiomRe =
    /\b(?:few|several)\s+(?:(?:working|business|full|calendar|consecutive)\s+)?(?:weeks?|wks?)\b/g;
  const neutralPhraseRe =
    /\b(?:special\s+delivery|delivery\s+time|for\s+delivery|signed\s+for|on\s+all\s+orders|mon\s*[-–—]\s*fri|(?:(?:1st|2nd|first|second)\s+)?class(?:\s+post)?)\b/g;
  const neutralClauseWordRe =
    /\b(?:royal\s+mail|parcelforce|dpd|evri|hermes|yodel|ups|fedex|dhl|apc|dx|tnt|tracked|signed|express|standard|economy|courier|guaranteed|mainland|please|free|uk|within|in|about|approx(?:imately)?|around|up\s+to|or|maybe|usually|typically|only|working|business|full|calendar|consecutive|service|allow|estimated|est|expected|via|by|the|a|takes?|1st|2nd|class)\b/g;
  const durationStart = `(?:${qty}\\b|next\\s+(?:(?:working|business)\\s+)?day\\b|same\\s+day\\b|(?:few|several)\\s+)`;
  const neutralBeforeShippingRe = new RegExp(
    `(\\b(?:royal\\s+mail|parcelforce|dpd|evri|hermes|yodel|ups|fedex|dhl|apc|dx|tnt|tracked|signed(?:\\s+for)?|express|standard|economy|courier|guaranteed|mainland|free|uk|working|business|full|calendar|consecutive|service|(?:(?:1st|2nd|first|second)\\s+)?class)\\s+)(?:shipping|postage)\\b(?=\\s+(?!in\\b|within\\b)${durationStart})`,
    "g"
  );
  const leadingShippingColonRe = new RegExp(
    `^(?:shipping|postage)\\s*:(?=\\s*(?!in\\b|within\\b)${durationStart})`
  );

  const clauseHasTime = (clause: string): boolean => {
    withUnitRe.lastIndex = 0;
    if (withUnitRe.test(clause)) return true;
    dayMaybeRe.lastIndex = 0;
    if (dayMaybeRe.test(clause)) return true;
    weekMaybeRe.lastIndex = 0;
    if (weekMaybeRe.test(clause)) return true;
    nextOrSameDayIdiomRe.lastIndex = 0;
    if (nextOrSameDayIdiomRe.test(clause)) return true;
    fewWeeksIdiomRe.lastIndex = 0;
    if (fewWeeksIdiomRe.test(clause)) return true;
    const withoutUnits = clause.replace(withUnitRe, " ");
    bareRe.lastIndex = 0;
    return bareRe.test(withoutUnits);
  };

  const clauseRemainder = (clause: string): string => {
    deliveryWordRe.lastIndex = 0;
    const hasDeliveryWord = deliveryWordRe.test(clause);
    let cleaned = clause
      .replace(neutralBeforeShippingRe, "$1 ")
      .replace(leadingShippingColonRe, " ")
      .replace(dayMaybeRe, " ")
      .replace(weekMaybeRe, " ")
      .replace(withUnitRe, " ")
      .replace(nextOrSameDayIdiomRe, " ")
      .replace(fewWeeksIdiomRe, " ")
      .replace(bareRe, " ");
    if (hasDeliveryWord) {
      cleaned = cleaned.replace(dispatchSuffixInDeliveryRe, " ");
    }
    cleaned = cleaned
      .replace(neutralPhraseRe, " ")
      .replace(deliveryWordRe, " ")
      .replace(/\bby\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/g, " ")
      .replace(neutralClauseWordRe, " ")
      .replace(/[\s\-–—/:+~]+/g, " ")
      .trim();
    return cleaned;
  };

  const analyzed = rawClauses.map((clause) => {
    deliveryWordRe.lastIndex = 0;
    const hasDeliveryWord = deliveryWordRe.test(clause);
    const hasTime = clauseHasTime(clause);
    const isClean = clauseRemainder(clause) === "";
    const hasNoOrNot = /\b(?:no|not)\b/.test(clause);
    const isNextDayDelivery =
      !hasNoOrNot &&
      (forNextDayDeliveryRe.test(clause) || (nextDayDeliveryRe.test(clause) && isClean));
    return { hasDeliveryWord, hasTime, isClean, isNextDayDelivery };
  });

  const hasTrustedClause = analyzed.some((c, idx) => {
    if (c.isNextDayDelivery) return true;
    if (!c.hasTime || !c.isClean) return false;
    if (c.hasDeliveryWord) return true;
    return analyzed.every((other, j) => j === idx || other.isClean || other.hasTime);
  });

  return hasTrustedClause ? capped : 10;
}

/**
 * Payout auto-release schedule (no carrier-tracking API at launch; sellers can NEVER self-declare delivery):
 * - Digital-only: paidAt + DIGITAL_HOLD_DAYS (7 calendar days)
 * - Tracked physical: shippedAt + expectedMaxDeliveryDays (UTC working days, Mon-Fri, no bank holidays) + TRACKED_AUTO_RELEASE_DAYS (7 calendar days)
 * - Untracked physical: shippedAt + expectedMaxDeliveryDays (UTC working days, Mon-Fri, no bank holidays) + UNTRACKED_AUTO_RELEASE_DAYS (7 calendar days)
 */
export function computeStallReleaseAt(input: {
  isDigitalOnly: boolean;
  tracked: boolean;
  paidAt?: Date | null;
  shippedAt?: Date | null;
  expectedMaxDeliveryDays?: number | null;
  speed?: ShippingSpeed | string | null;
}): Date | null {
  if (input.isDigitalOnly && input.paidAt) {
    return addDays(input.paidAt, DIGITAL_HOLD_DAYS);
  }
  if (input.shippedAt) {
    const maxDays =
      typeof input.expectedMaxDeliveryDays === "number" &&
      Number.isFinite(input.expectedMaxDeliveryDays) &&
      input.expectedMaxDeliveryDays > 0
        ? Math.min(30, Math.round(input.expectedMaxDeliveryDays))
        : parseMaxDeliveryDays(null, input.speed);
    const holdDays = input.tracked ? TRACKED_AUTO_RELEASE_DAYS : UNTRACKED_AUTO_RELEASE_DAYS;
    return addDays(addWorkingDaysUtc(input.shippedAt, maxDays), holdDays);
  }
  return null;
}

/**
 * Validates a private digital download path for a stall product.
 * Forces bucket 'stall-digital' (never encoded in the path), requires `${storeId}/` prefix,
 * and rejects path traversal (`..`), backslashes, null bytes, or leading slashes.
 */
export function validateStallDigitalFilePath(
  storeId: string,
  rawPath: string | null | undefined
): { ok: true; bucket: typeof STALL_DIGITAL_BUCKET; objectPath: string } | { ok: false; error: string } {
  const trimmed = (rawPath || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Digital file path is empty." };
  }
  if (!storeId || !/^[0-9a-f-]{36}$/i.test(storeId)) {
    return { ok: false, error: "Invalid store identifier." };
  }
  if (
    trimmed.startsWith("/") ||
    trimmed.includes("..") ||
    trimmed.includes("\\") ||
    trimmed.includes("\0")
  ) {
    return { ok: false, error: "Invalid digital file path." };
  }
  const requiredPrefix = `${storeId}/`;
  if (!trimmed.startsWith(requiredPrefix) || trimmed.length <= requiredPrefix.length) {
    return { ok: false, error: "Digital file path must be stored inside this stall's folder." };
  }
  const remainder = trimmed.slice(requiredPrefix.length);
  if (!remainder || remainder.startsWith("/") || remainder.includes("//")) {
    return { ok: false, error: "Invalid digital file path." };
  }
  return { ok: true, bucket: STALL_DIGITAL_BUCKET, objectPath: trimmed };
}

/**
 * The stock a cart or order line draws on: the item, or one variant of it. The dress in Clay / S and the
 * dress in Navy / S have separate stock.
 */
export const stockKey = (productId: string, variantId?: string | null) =>
  variantId ? `${productId}|${variantId}` : productId;

/**
 * Aggregate duplicate cart lines (same item, same variant) before checking stock to prevent oversell via split lines.
 */
export function aggregateCheckoutQuantities(
  items: Array<{ productId: string; variantId?: string | null; quantity: number }>
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const item of items) {
    if (!item.productId) continue;
    const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
    const key = stockKey(item.productId, item.variantId);
    totals.set(key, (totals.get(key) ?? 0) + qty);
  }
  return totals;
}

export function isEuWithdrawalEligible(input: {
  sellerType: string | null | undefined;
  buyerCountry: string | null | undefined;
  isDigitalOnly: boolean;
  digitalWaiverAcceptedAt: string | null | undefined;
  deliveredAt: string | null | undefined;
  status: string | null | undefined;
  paymentStatus?: string | null | undefined;
  withdrawalStatus: string | null | undefined;
  now?: Date;
}): boolean {
  if (input.paymentStatus !== undefined && input.paymentStatus !== "paid") return false;
  if (input.sellerType !== "trader") return false;
  if (!isEuCountry(input.buyerCountry)) return false;
  if (input.isDigitalOnly && input.digitalWaiverAcceptedAt) return false;
  if (input.status === "cancelled" || input.status === "refunded") return false;
  if (input.withdrawalStatus) return false;
  if (!input.deliveredAt) return true;
  const delivered = new Date(input.deliveredAt);
  if (Number.isNaN(delivered.getTime())) return false;
  const now = input.now ?? new Date();
  return now.getTime() <= addDays(delivered, EU_WITHDRAWAL_WINDOW_DAYS).getTime();
}
