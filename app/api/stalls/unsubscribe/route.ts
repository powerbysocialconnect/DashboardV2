import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isUnsubscribeToken } from "@/lib/stalls/chatToken";
import { chatFailure, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { cleanEmail } from "@/lib/stalls/messageRules";

/** Turns stall emails off, or back on. POST only, so a mail scanner opening the link changes nothing. */
export async function POST(request: NextRequest) {
  try {
    const body = await readBody(request);
    const email = cleanEmail(body.email);
    if (!email || typeof body.k !== "string" || !isUnsubscribeToken(email, body.k)) {
      return refuse("This link is not valid.", 404);
    }
    const table = createAdminClient().from("stall_email_optouts");
    const { error } = body.on === true ? await table.delete().eq("email", email) : await table.upsert({ email });
    if (error) throw error;
    return reply({ ok: true });
  } catch (err) {
    return chatFailure(err);
  }
}
