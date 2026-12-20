/** Stall chats and offers. Server only: every function takes the service-role client. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getThemeByCode } from "@/lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig } from "@/lib/themes/validateThemeConfig";
import type { ThemeConfigData } from "@/lib/themes/types";
import { isUuid } from "@/lib/products/handle";
import { resolveStallLook, type StallLook } from "./look";
import { isStallBlocked } from "./moderation";
import { isStallStore } from "./plans";
import { calculateSingleItemTotals, poundsToPence } from "./pricing";
import { formatStallMoney, stallCurrencyOf, type StallCurrency } from "./currencies";
import {
  containsLink,
  ACCEPTED_OFFER_HOURS,
  BUYER_MESSAGE_LIMIT,
  BUYER_NEW_THREAD_LIMIT,
  BUYER_OFFER_LIMIT,
  PENDING_OFFER_HOURS,
  canAnswerOffer,
  hoursFrom,
  offerProblem,
  offerState,
  type OfferRow,
  type OfferState,
} from "./messageRules";

export type ChatRole = "buyer" | "seller";

/** A refusal with words the person can act on. */
export class ChatError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface ChatStall {
  id: string;
  name: string;
  subdomain: string;
  ownerId: string | null;
  planName: string | null;
  logoUrl: string | null;
  /** Closed, paused or payouts frozen: buyers cannot post, sellers can still read. */
  blocked: boolean;
  /** The currency buyers pay in, from the seller country (same rule as checkout). */
  currency: StallCurrency;
  /** Admin switch (stores.buyer_protection_enabled). false: no fee and no Buyer Protection wording. */
  buyerProtection: boolean;
}

export interface ChatItem {
  id: string;
  title: string;
  handle: string | null;
  pricePounds: number;
  postagePounds: number;
  image: string;
  size: string;
  condition: string;
  sold: boolean;
  stock: number;
  oneOfOne: boolean;
  acceptOffers: boolean;
}

export interface ThreadRow {
  id: string;
  store_id: string;
  product_id: string | null;
  item_title: string | null;
  buyer_name: string;
  buyer_email: string;
  buyer_user_id?: string | null;
  /** Bumped to revoke every chat link already sent for this thread. */
  token_version: number;
  created_at: string;
  last_message_at: string;
}

export interface ChatMessage {
  id: string;
  from: ChatRole;
  text: string;
  at: string;
}

export interface ChatOffer {
  id: string;
  amountPence: number;
  /** Item price plus Buyer Protection: the headline figure. */
  allInPence: number;
  madeBy: ChatRole;
  state: OfferState;
  expiresAt: string;
  at: string;
  canAnswer: boolean;
}

export interface ChatView {
  threadId: string;
  stallName: string;
  subdomain: string;
  currency: StallCurrency;
  /** false: this stall has Buyer Protection switched off (no fee, no wording). */
  buyerProtection: boolean;
  buyerName: string;
  itemTitle: string | null;
  item: ChatItem | null;
  offersOn: boolean;
  messages: ChatMessage[];
  offers: ChatOffer[];
}

export async function loadChatStall(
  admin: SupabaseClient,
  ref: { storeId?: unknown; subdomain?: unknown }
): Promise<ChatStall | null> {
  const query = admin.from("stores").select("*");
  let row;
  if (typeof ref.storeId === "string" && isUuid(ref.storeId)) {
    ({ data: row } = await query.eq("id", ref.storeId).maybeSingle());
  } else if (typeof ref.subdomain === "string" && /^[a-z0-9-]{1,63}$/i.test(ref.subdomain)) {
    ({ data: row } = await query.eq("subdomain", ref.subdomain.toLowerCase()).maybeSingle());
  }
  if (!row || !isStallStore(row) || row.public_status === "trashed") return null;
  return {
    id: row.id,
    name: row.name,
    subdomain: row.subdomain,
    ownerId: row.owner_id,
    planName: row.current_plan_name,
    logoUrl: row.logo_url,
    blocked: isStallBlocked(row),
    currency: stallCurrencyOf(row).currency,
    buyerProtection: row.buyer_protection_enabled !== false,
  };
}

export async function loadStallLook(admin: SupabaseClient, storeId: string): Promise<StallLook | null> {
  const { data } = await admin
    .from("store_theme_configs")
    .select("theme_code, theme_settings")
    .eq("store_id", storeId)
    .maybeSingle();
  const theme = getThemeByCode(data?.theme_code || "core");
  if (!theme) return null;
  const stored = data?.theme_settings as ThemeConfigData | null | undefined;
  const sanitized = stored ? sanitizeStoredConfig(theme, { tokens: stored.tokens, sections: stored.sections }) : null;
  return resolveStallLook(theme, mergeThemeConfigWithDefaults(theme, sanitized).tokens as Record<string, unknown>);
}

const ITEM_COLUMNS =
  "id, name, handle, price, postage_price, image_url, image_urls, size_label, condition, stock, active, one_of_one, accept_offers";

export async function loadChatItems(admin: SupabaseClient, storeId: string, ids: string[]) {
  const wanted = [...new Set(ids.filter((id) => isUuid(id)))];
  const found = new Map<string, ChatItem>();
  if (wanted.length === 0) return found;
  const { data, error } = await admin.from("products").select(ITEM_COLUMNS).eq("store_id", storeId).in("id", wanted);
  if (error) throw error;
  for (const row of data ?? []) {
    const stock = Number(row.stock ?? 1);
    found.set(row.id, {
      id: row.id,
      title: row.name,
      handle: row.handle,
      pricePounds: Number(row.price) || 0,
      postagePounds: Number(row.postage_price) || 0,
      image: (Array.isArray(row.image_urls) ? row.image_urls[0] : "") || row.image_url || "",
      size: row.size_label || "",
      condition: row.condition || "",
      sold: row.active === false || stock <= 0,
      stock,
      oneOfOne: row.one_of_one === true,
      acceptOffers: row.accept_offers === true,
    });
  }
  return found;
}

export const loadChatItem = async (admin: SupabaseClient, storeId: string, itemId: string) =>
  (await loadChatItems(admin, storeId, [itemId])).get(itemId) ?? null;

/** Every plan has offers, so only the item decides. */
export const offersOpen = (item: ChatItem | null) => Boolean(item && !item.sold && item.acceptOffers);

export async function loadThread(admin: SupabaseClient, threadId: unknown, storeId?: string): Promise<ThreadRow | null> {
  if (typeof threadId !== "string" || !isUuid(threadId)) return null;
  let query = admin.from("stall_threads").select("*").eq("id", threadId);
  if (storeId) query = query.eq("store_id", storeId);
  const { data } = await query.maybeSingle();
  return (data as ThreadRow | null) ?? null;
}

const since = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

async function buyerThreadIds(admin: SupabaseClient, storeId: string, email: string) {
  const { data, error } = await admin.from("stall_threads").select("id").eq("store_id", storeId).eq("buyer_email", email);
  if (error) throw error;
  return (data ?? []).map((t) => t.id as string);
}

/** Counted in the database, so the limit holds across servers and restarts. */
async function assertUnderLimit(admin: SupabaseClient, storeId: string, email: string, what: "message" | "offer") {
  const ids = await buyerThreadIds(admin, storeId, email);
  if (ids.length === 0) return;
  const limit = what === "message" ? BUYER_MESSAGE_LIMIT : BUYER_OFFER_LIMIT;
  let query = admin
    .from(what === "message" ? "project_notes" : "stall_offers")
    .select("id", { count: "exact", head: true })
    .gte("created_at", since(limit.minutes));
  query =
    what === "message"
      ? query.in("stall_thread_id", ids).eq("sender_role", "buyer")
      : query.in("thread_id", ids).eq("made_by", "buyer");
  const { count, error } = await query;
  if (error) throw error;
  if ((count ?? 0) >= limit.max) {
    throw new ChatError(
      what === "message"
        ? "You have sent a lot of messages. Please wait a few minutes and try again."
        : "You have made several offers today. Please try again tomorrow.",
      429
    );
  }
}

/**
 * A first message always starts its own thread. It never attaches to an existing thread by email alone:
 * the email is not proven here, so that would let anyone write into a real buyer's chat. Follow-ups go
 * through the signed link, which names the thread.
 */
export async function createThread(
  admin: SupabaseClient,
  input: { stall: ChatStall; item: ChatItem | null; name: string; email: string; buyerUserId?: string }
): Promise<ThreadRow> {
  const { count } = await admin
    .from("stall_threads")
    .select("id", { count: "exact", head: true })
    .eq("store_id", input.stall.id)
    .eq("buyer_email", input.email)
    .gte("created_at", since(BUYER_NEW_THREAD_LIMIT.minutes));
  if ((count ?? 0) >= BUYER_NEW_THREAD_LIMIT.max) {
    throw new ChatError("You have started several chats. Please wait an hour and try again.", 429);
  }
  const { data, error } = await admin
    .from("stall_threads")
    .insert({
      store_id: input.stall.id,
      product_id: input.item?.id ?? null,
      item_title: input.item?.title ?? null,
      buyer_name: input.name,
      buyer_email: input.email,
      ...(input.buyerUserId ? { buyer_user_id: input.buyerUserId } : {}),
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as ThreadRow;
}

const touch = (admin: SupabaseClient, threadId: string) =>
  admin.from("stall_threads").update({ last_message_at: new Date().toISOString() }).eq("id", threadId);

export async function addMessage(admin: SupabaseClient, thread: ThreadRow, role: ChatRole, text: string) {
  if (!text) throw new ChatError("Write a message first.");
  if (role === "buyer") await assertUnderLimit(admin, thread.store_id, thread.buyer_email, "message");
  // A buyer never sends a web address (nobody has proven who they are); a seller may after their first message.
  if (containsLink(text) && role === "buyer") {
    throw new ChatError("Links are not allowed in messages from buyers. Please do not include links or web addresses (anything like word.word), then send it again.");
  }
  if (containsLink(text)) {
    const { count } = await admin
      .from("project_notes")
      .select("id", { count: "exact", head: true })
      .eq("stall_thread_id", thread.id)
      .eq("sender_role", role);
    if (!count) throw new ChatError("Links are not allowed in a first message. Please do not include links or web addresses (anything like word.word), then send it again.");
  }
  const { data, error } = await admin
    .from("project_notes")
    .insert({ store_id: thread.store_id, stall_thread_id: thread.id, sender_role: role, message: text, is_read: false })
    .select("id")
    .single();
  if (error) throw error;
  await touch(admin, thread.id);
  return data.id as string;
}

async function latestOffers(admin: SupabaseClient, threadId: string) {
  const { data, error } = await admin
    .from("stall_offers")
    .select("*")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as OfferRow[];
}

/** Checks an offer can be made, before anything is written. */
export async function assertCanOffer(
  admin: SupabaseClient,
  stall: ChatStall,
  item: ChatItem | null,
  buyer: { email: string; thread: ThreadRow | null },
  amountPence: number
) {
  if (stall.blocked) throw new ChatError("This stall is not taking messages or offers right now.", 409);
  if (!item || !offersOpen(item)) throw new ChatError("This item is not taking offers.", 409);
  const problem = offerProblem(amountPence, poundsToPence(item.pricePounds));
  if (problem) throw new ChatError(problem);
  await assertUnderLimit(admin, stall.id, buyer.email, "offer");
  if (!buyer.thread) return;
  for (const offer of await latestOffers(admin, buyer.thread.id)) {
    const state = offerState(offer);
    if (state === "pending") {
      throw new ChatError(
        offer.made_by === "buyer"
          ? "Your last offer is still waiting for an answer."
          : "The seller suggested a price. Accept or decline it first.",
        409
      );
    }
    if (state === "accepted") throw new ChatError("You already have an accepted price for this item.", 409);
  }
}

async function insertOffer(
  admin: SupabaseClient,
  thread: ThreadRow,
  itemId: string,
  amountPence: number,
  madeBy: ChatRole
) {
  // An offer that ran out of time must not block the next one (one pending offer per chat).
  await admin
    .from("stall_offers")
    .update({ status: "expired" })
    .eq("thread_id", thread.id)
    .eq("status", "pending")
    .lte("expires_at", new Date().toISOString());
  const { data, error } = await admin
    .from("stall_offers")
    .insert({
      thread_id: thread.id,
      product_id: itemId,
      amount_pence: amountPence,
      made_by: madeBy,
      expires_at: hoursFrom(PENDING_OFFER_HOURS),
    })
    .select("id")
    .single();
  if (error?.code === "23505") throw new ChatError("There is already an offer waiting for an answer.", 409);
  if (error) throw error;
  await touch(admin, thread.id);
  return data.id as string;
}

export async function createBuyerOffer(
  admin: SupabaseClient,
  stall: ChatStall,
  thread: ThreadRow,
  item: ChatItem | null,
  amountPence: number
) {
  await assertCanOffer(admin, stall, item, { email: thread.buyer_email, thread }, amountPence);
  return insertOffer(admin, thread, item!.id, amountPence, "buyer");
}

export type OfferAnswer = "accept" | "decline" | "counter";

/** The other side answers a waiting offer. Returns the offer that now matters. */
export async function answerOffer(
  admin: SupabaseClient,
  input: { thread: ThreadRow; item: ChatItem | null; role: ChatRole; offerId: unknown; answer: OfferAnswer; counterPence?: number }
): Promise<{ offerId: string; amountPence: number }> {
  const offer = (await latestOffers(admin, input.thread.id)).find((o) => o.id === input.offerId);
  if (!offer || !canAnswerOffer(offer, input.role)) throw new ChatError("This offer can no longer be answered.", 409);
  const item = input.item;
  if (input.answer !== "decline" && (!item || item.sold)) throw new ChatError("This item has been sold.", 409);
  if (input.answer === "counter") {
    if (input.role !== "seller") throw new ChatError("Only the seller can suggest another price.", 403);
    const problem = offerProblem(input.counterPence ?? 0, poundsToPence(item!.pricePounds));
    if (problem) throw new ChatError(problem);
    if (input.counterPence === offer.amount_pence) throw new ChatError("That is the same price. Accept it instead.");
  }

  const status = input.answer === "accept" ? "accepted" : input.answer === "decline" ? "declined" : "countered";
  const { data, error } = await admin
    .from("stall_offers")
    .update({
      status,
      responded_at: new Date().toISOString(),
      ...(status === "accepted" ? { expires_at: hoursFrom(ACCEPTED_OFFER_HOURS) } : {}),
    })
    .eq("id", offer.id)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new ChatError("This offer was already answered.", 409);
  await touch(admin, input.thread.id);

  if (input.answer === "counter") {
    const id = await insertOffer(admin, input.thread, offer.product_id, input.counterPence!, "seller");
    return { offerId: id, amountPence: input.counterPence! };
  }
  return { offerId: offer.id, amountPence: offer.amount_pence };
}

/** Price lines for an offer email: the all-in figure is what the buyer pays. */
export function offerFacts(
  item: ChatItem,
  amountPence: number,
  currency: StallCurrency = "GBP",
  buyerProtection = true
): [string, string][] {
  const totals = calculateSingleItemTotals(amountPence / 100, item.postagePounds, currency, buyerProtection);
  const money = (minor: number) => formatStallMoney(minor, currency);
  return [
    ["Item price now", money(poundsToPence(item.pricePounds))],
    ["Offer", money(totals.itemSubtotalPence)],
    ...(buyerProtection ? ([["Buyer Protection", money(totals.buyerProtectionPence)]] as [string, string][]) : []),
    ["Buyer pays, before postage", money(totals.itemSubtotalPence + totals.buyerProtectionPence)],
    ["Postage", money(totals.postagePence)],
  ];
}

export async function chatView(
  admin: SupabaseClient,
  stall: ChatStall,
  thread: ThreadRow,
  role: ChatRole
): Promise<ChatView> {
  const [notes, offers, item] = await Promise.all([
    admin
      .from("project_notes")
      .select("id, sender_role, message, created_at")
      .eq("stall_thread_id", thread.id)
      .order("created_at", { ascending: true }),
    latestOffers(admin, thread.id),
    thread.product_id ? loadChatItem(admin, stall.id, thread.product_id) : Promise.resolve(null),
  ]);
  if (notes.error) throw notes.error;

  await admin
    .from("project_notes")
    .update({ is_read: true })
    .eq("stall_thread_id", thread.id)
    .eq("sender_role", role === "buyer" ? "seller" : "buyer")
    .eq("is_read", false);

  return {
    threadId: thread.id,
    stallName: stall.name,
    subdomain: stall.subdomain,
    currency: stall.currency,
    buyerProtection: stall.buyerProtection,
    buyerName: thread.buyer_name,
    itemTitle: item?.title ?? thread.item_title,
    item,
    offersOn: offersOpen(item),
    messages: (notes.data ?? []).map((n) => ({
      id: n.id,
      from: n.sender_role as ChatRole,
      text: n.message ?? "",
      at: n.created_at,
    })),
    offers: offers.map((o) => ({
      id: o.id,
      amountPence: o.amount_pence,
      allInPence: calculateSingleItemTotals(o.amount_pence / 100, 0, stall.currency, stall.buyerProtection).totalPence,
      madeBy: o.made_by,
      state: offerState(o),
      expiresAt: o.expires_at,
      at: o.created_at,
      canAnswer: canAnswerOffer(o, role),
    })),
  };
}

export interface ThreadSummary {
  id: string;
  buyerName: string;
  itemTitle: string | null;
  image: string;
  lastText: string;
  at: string;
  unread: number;
  /** A buyer's offer is waiting for the seller. */
  offerPence: number | null;
}

export async function sellerThreads(admin: SupabaseClient, storeId: string): Promise<ThreadSummary[]> {
  const { data: threads, error } = await admin
    .from("stall_threads")
    .select("*")
    .eq("store_id", storeId)
    .order("last_message_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const rows = (threads ?? []) as ThreadRow[];
  if (rows.length === 0) return [];
  const ids = rows.map((t) => t.id);
  const [notes, offers, items] = await Promise.all([
    admin
      .from("project_notes")
      .select("stall_thread_id, sender_role, message, is_read, created_at")
      .in("stall_thread_id", ids)
      .order("created_at", { ascending: false })
      .limit(1000),
    admin.from("stall_offers").select("*").in("thread_id", ids).eq("status", "pending"),
    loadChatItems(admin, storeId, rows.flatMap((t) => (t.product_id ? [t.product_id] : []))),
  ]);
  if (notes.error) throw notes.error;
  if (offers.error) throw offers.error;

  return rows.map((t) => {
    const own = (notes.data ?? []).filter((n) => n.stall_thread_id === t.id);
    const offer = ((offers.data ?? []) as OfferRow[]).find(
      (o) => o.thread_id === t.id && o.made_by === "buyer" && offerState(o) === "pending"
    );
    return {
      id: t.id,
      buyerName: t.buyer_name,
      itemTitle: (t.product_id ? items.get(t.product_id)?.title : null) ?? t.item_title,
      image: (t.product_id ? items.get(t.product_id)?.image : "") ?? "",
      lastText: own[0]?.message ?? "",
      at: t.last_message_at,
      unread: own.filter((n) => n.sender_role === "buyer" && !n.is_read).length,
      offerPence: offer?.amount_pence ?? null,
    };
  });
}

/** Chats that need the seller: unread messages or an offer waiting. For the nav badge. */
export async function sellerUnreadCount(admin: SupabaseClient, storeId: string): Promise<number> {
  return (await sellerThreads(admin, storeId)).filter((t) => t.unread > 0 || t.offerPence !== null).length;
}
