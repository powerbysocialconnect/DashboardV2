import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/products/handle";
import { chatFailure, ipLimited, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { cleanEmail, cleanMessage, containsLink, parseOfferPence } from "@/lib/stalls/messageRules";
import {
  addMessage,
  assertCanOffer,
  createBuyerOffer,
  findOrCreateThread,
  findThread,
  loadChatItem,
  loadChatStall,
  offerFacts,
} from "@/lib/stalls/messaging";
import { notifyStall } from "@/lib/stalls/notifyStall";

/**
 * A buyer's first message or offer, from a stall or item page. No account is needed.
 * The email address is not proven here, so the private chat link is only ever sent by email.
 */
export async function POST(request: NextRequest) {
  try {
    if (ipLimited(request, "stall-contact", 6)) return refuse("Please wait a minute and try again.", 429);
    const body = await readBody(request);
    // Honeypot: a person never sees this field.
    if (body.website) return reply({ ok: true });

    const name = cleanMessage(body.name).replace(/\s+/g, " ").slice(0, 60);
    const email = cleanEmail(body.email);
    const message = cleanMessage(body.message);
    const offering = body.offer !== undefined && body.offer !== null && body.offer !== "";
    if (!name) return refuse("Enter your name.");
    if (!email) return refuse("Enter a valid email address.");
    if (!offering && !message) return refuse("Write a message first.");
    if (containsLink(message) || containsLink(name)) {
      return refuse("Links are not allowed in a first message. Take the web address out and send it again.");
    }

    const admin = createAdminClient();
    const stall = await loadChatStall(admin, body);
    if (!stall) return refuse("This stall was not found.", 404);
    let item = null;
    if (body.itemId) {
      item = isUuid(String(body.itemId)) ? await loadChatItem(admin, stall.id, String(body.itemId)) : null;
      if (!item) return refuse("This item was not found.", 404);
    }

    const pence = offering ? parseOfferPence(body.offer) : 0;
    if (offering) {
      // Refuse before anything is saved, so a bad amount leaves no empty chat behind.
      const existing = await findThread(admin, stall.id, email, item?.id ?? null);
      await assertCanOffer(admin, stall, item, { email, thread: existing }, pence);
    }

    const thread = await findOrCreateThread(admin, { stall, item, name, email });
    const messageId = message ? await addMessage(admin, thread, "buyer", message) : null;
    const offerId = offering ? await createBuyerOffer(admin, stall, thread, item, pence) : null;

    const facts = offering ? offerFacts(item!, pence) : undefined;
    const eventId = offerId ?? messageId!;
    await Promise.all([
      notifyStall(admin, {
        kind: offering ? "offer" : "message",
        to: "seller",
        stall,
        thread,
        text: message || null,
        facts,
        eventId,
      }),
      notifyStall(admin, { kind: "message_sent", to: "buyer", stall, thread, text: message || null, facts, eventId }),
    ]);
    return reply({ ok: true });
  } catch (err) {
    return chatFailure(err);
  }
}
