import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { parseChatToken } from "@/lib/stalls/chatToken";
import { chatFailure, ipLimited, readBody, refuse, reply, stallLimited } from "@/lib/stalls/chatHttp";
import { runChatAction } from "@/lib/stalls/chatActions";
import { chatView, loadChatStall, loadThread } from "@/lib/stalls/messaging";
import { siteWords } from "@/lib/stalls/siteWords";

type Props = { params: Promise<{ threadId: string }> };

const GONE = "This chat link is not valid. Open the newest email about this chat.";

/** The signed token in the buyer's emailed link is what proves who they are. */
async function openChat(threadId: string, token: unknown) {
  const parsed = parseChatToken(token);
  if (!parsed || parsed.threadId !== threadId) return null;
  const admin = createAdminClient();
  const thread = await loadThread(admin, threadId);
  // A revoked or rotated link names an older version.
  if (thread && thread.token_version !== parsed.version) return null;
  const stall = thread ? await loadChatStall(admin, { storeId: thread.store_id }) : null;
  return thread && stall ? { admin, thread, stall } : null;
}

export async function GET(request: NextRequest, props: Props) {
  try {
    const { threadId } = await props.params;
    const open = await openChat(threadId, request.nextUrl.searchParams.get("k"));
    if (!open) return refuse(GONE, 404);
    return reply({ chat: await chatView(open.admin, open.stall, open.thread, "buyer") });
  } catch (err) {
    return chatFailure(err);
  }
}

export async function POST(request: NextRequest, props: Props) {
  try {
    const { threadId } = await props.params;
    const body = await readBody(request);
    const open = await openChat(threadId, body.k);
    if (!open) return refuse(GONE, 404);
    const { admin, thread, stall } = open;
    if (await ipLimited(admin, request, "stall-chat", 30)) return refuse("Please wait a minute and try again.", 429);
    if (await stallLimited(admin, stall.id, "chat", 600)) return refuse(siteWords(Boolean(stall.storeCheckout))("This stall is busy. Please try again in a while."), 429);
    await runChatAction(admin, { stall, thread, role: "buyer", reporterEmail: thread.buyer_email }, body);
    return reply({ chat: await chatView(admin, stall, thread, "buyer") });
  } catch (err) {
    return chatFailure(err);
  }
}
