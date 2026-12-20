import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { chatFailure, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { cleanMessage } from "@/lib/stalls/messageRules";
import { sessionBuyer } from "@/lib/stalls/buyer";
import { sameOrigin } from "@/lib/stalls/buyerTokens";

/** Name and the stall message/offer email switch. The email itself is the signed-in one. */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again.", 403);
    const admin = createAdminClient();
    const buyer = await sessionBuyer(admin);
    if (!buyer) return refuse("Sign in again.", 401);
    const body = await readBody(request);
    const name = cleanMessage(body.name).replace(/\s+/g, " ").slice(0, 60);
    if (!name) return refuse("Enter your name.");
    const { error } = await admin.from("profiles").update({ full_name: name }).eq("id", buyer.userId);
    if (error) throw error;
    const optouts = admin.from("stall_email_optouts");
    const saved =
      body.emails === false
        ? await optouts.upsert({ email: buyer.email })
        : await optouts.delete().eq("email", buyer.email);
    if (saved.error) throw saved.error;
    return reply({ ok: true });
  } catch (err) {
    return chatFailure(err);
  }
}
