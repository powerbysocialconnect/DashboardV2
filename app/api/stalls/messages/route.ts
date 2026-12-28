import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/products/handle";
import { chatFailure, emailLimited, ipLimited, readBody, refuse, reply, stallLimited } from "@/lib/stalls/chatHttp";
import { cleanMessage, containsLink, parseOfferPence } from "@/lib/stalls/messageRules";
import {
  addMessage,
  assertCanOffer,
  createBuyerOffer,
  createThread,
  loadChatItem,
  loadChatStall,
  offerFacts,
} from "@/lib/stalls/messaging";
import { notifyStall } from "@/lib/stalls/notifyStall";
import { getStallBuyer } from "@/lib/stalls/buyer";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { siteWords } from "@/lib/stalls/siteWords";

/**
 * A buyer's first message or offer, from a stall or item page. It needs a signed-in buyer with a proven email;
 * the account's email is used and any email in the request is ignored. Always a new thread, and the confirmation
 * email repeats nothing the sender typed.
 */
export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "stall-contact", 6)) return refuse("Please wait a minute and try again.", 429);
    const body = await readBody(request);
    // Honeypot: a person never sees this field.
    if (body.website) return reply({ ok: true });

    const typedName = cleanMessage(body.name).replace(/\s+/g, " ").slice(0, 60);
    const message = cleanMessage(body.message);
    const offering = body.offer !== undefined && body.offer !== null && body.offer !== "";
    if (!offering && !message) return refuse("Write a message first.");
    if (containsLink(message) || containsLink(typedName)) {
      return refuse("Links are not allowed in a first message. Please do not include links or web addresses (anything like word.word), then send it again.");
    }

    const stall = await loadChatStall(admin, body);
    if (!stall) return refuse("This stall was not found.", 404);
    const say = siteWords(Boolean(stall.storeCheckout));
    const buyer = sameOrigin(request) ? await getStallBuyer(admin, request, stall.id) : null;
    if (!buyer) return reply({ error: "Confirm your email to send this.", code: "sign_in" }, 401);
    const email = buyer.email;
    const name = typedName || buyer.name.slice(0, 60);
    if (!name) return reply({ error: "Enter your name.", code: "name" }, 400);
    if (containsLink(name)) return refuse("Links are not allowed in your name.");
    // Kept for next time, so a buyer is not asked again. A saved name is never replaced.
    if (typedName && !buyer.name) {
      await admin.from("profiles").update({ full_name: typedName }).eq("id", buyer.userId);
    }
    if (await emailLimited(admin, email, 8)) return refuse("Too many messages from this email address. Please try again later.", 429);
    if (stall.blocked) return refuse(say("This stall is not taking messages right now."), 409);
    if (await stallLimited(admin, stall.id, "contact", 120)) {
      return refuse(say("This stall has had a lot of messages. Please try again in a while."), 429);
    }
    let item = null;
    if (body.itemId) {
      item = isUuid(String(body.itemId)) ? await loadChatItem(admin, stall.id, String(body.itemId), { variantId: body.variantId }) : null;
      if (!item) return refuse("This item was not found.", 404);
    }

    const pence = offering ? parseOfferPence(body.offer) : 0;
    if (offering) {
      // Refuse before anything is saved, so a bad amount leaves no empty chat behind.
      await assertCanOffer(admin, stall, item, { email, thread: null }, pence);
    }

    const thread = await createThread(admin, { stall, item, name, email, buyerUserId: buyer.userId });
    const messageId = message ? await addMessage(admin, thread, "buyer", message) : null;
    const offerId = offering ? await createBuyerOffer(admin, stall, thread, item, pence) : null;

    const facts = offering ? offerFacts(item!, pence, stall.currency, stall.buyerProtection) : undefined;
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
      // Neutral on purpose: this email goes to an address nobody has proven, so it carries no text from the sender.
      notifyStall(admin, { kind: "message_sent", to: "buyer", stall, thread, eventId }),
    ]);
    return reply({ ok: true });
  } catch (err) {
    return chatFailure(err);
  }
}
