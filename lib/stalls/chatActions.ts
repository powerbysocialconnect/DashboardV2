/** What a buyer or a seller can do inside one chat. Server only. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanMessage, isReportReason, parseOfferPence } from "./messageRules";
import {
  ChatError,
  addMessage,
  answerOffer,
  createBuyerOffer,
  loadChatItem,
  offerFacts,
  type ChatRole,
  type ChatStall,
  type ThreadRow,
} from "./messaging";
import { notifyStall } from "./notifyStall";

export async function runChatAction(
  admin: SupabaseClient,
  ctx: { stall: ChatStall; thread: ThreadRow; role: ChatRole; reporterEmail: string | null },
  body: Record<string, unknown>
): Promise<void> {
  const { stall, thread, role } = ctx;
  const other: ChatRole = role === "buyer" ? "seller" : "buyer";
  // A closed, paused or frozen stall takes nothing new. Reading, declining and reporting still work.
  if (stall.blocked && (body.action === "message" || body.action === "offer" || body.action === "accept" || body.action === "counter")) {
    throw new ChatError("This stall is not taking messages or offers right now.", 409);
  }
  const item = thread.product_id ? await loadChatItem(admin, stall.id, thread.product_id) : null;

  switch (body.action) {
    case "message": {
      const text = cleanMessage(body.message);
      const id = await addMessage(admin, thread, role, text);
      await notifyStall(admin, { kind: "message", to: other, stall, thread, text, eventId: id });
      return;
    }
    case "offer": {
      if (role !== "buyer") throw new ChatError("Only a buyer can make an offer.", 403);
      const pence = parseOfferPence(body.amount);
      const id = await createBuyerOffer(admin, stall, thread, item, pence);
      await notifyStall(admin, { kind: "offer", to: "seller", stall, thread, facts: offerFacts(item!, pence, stall.currency, stall.buyerProtection), eventId: id });
      return;
    }
    case "accept":
    case "decline":
    case "counter": {
      const done = await answerOffer(admin, {
        thread,
        item,
        role,
        offerId: body.offerId,
        answer: body.action,
        counterPence: body.action === "counter" ? parseOfferPence(body.amount) : undefined,
      });
      const kind = body.action === "accept" ? "accepted" : body.action === "decline" ? "declined" : "countered";
      await notifyStall(admin, {
        kind,
        to: other,
        stall,
        thread,
        facts: item ? offerFacts(item, done.amountPence, stall.currency, stall.buyerProtection) : undefined,
        eventId: `${done.offerId}-${kind}`,
      });
      return;
    }
    case "report": {
      if (!isReportReason(body.reason)) throw new ChatError("Choose what went wrong.");
      const { data: already } = await admin
        .from("stall_reports")
        .select("id")
        .eq("thread_id", thread.id)
        .eq("reporter_role", role)
        .eq("status", "open")
        .limit(1);
      if (already?.length) return;
      const { error } = await admin.from("stall_reports").insert({
        store_id: stall.id,
        product_id: thread.product_id,
        thread_id: thread.id,
        reporter_role: role,
        reporter_email: ctx.reporterEmail,
        reason: body.reason,
        details: cleanMessage(body.details) || null,
      });
      if (error) throw error;
      return;
    }
    default:
      throw new ChatError("Unknown action.");
  }
}
