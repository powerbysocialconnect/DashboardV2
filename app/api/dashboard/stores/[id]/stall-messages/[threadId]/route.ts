import { NextRequest } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { chatFailure, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { runChatAction } from "@/lib/stalls/chatActions";
import { chatView, loadChatStall, loadThread } from "@/lib/stalls/messaging";
import { recordStallAudit } from "@/lib/stalls/members";

type Props = { params: Promise<{ id: string; threadId: string }> };

async function openChat(props: Props) {
  const { id, threadId } = await props.params;
  if (!isUuid(id)) return { refused: refuse("Stall not found.", 404) } as const;
  const access = await assertStoreOwnerOrAdmin(id, undefined, { allowCoOwner: true });
  if ("error" in access) return { refused: refuse(access.error ?? "Not allowed.", access.status ?? 403) } as const;
  if (access.memberRole !== "owner" && access.memberRole !== "co_owner") {
    return { refused: refuse("Only the stall owner or a co-owner can view or reply to buyer messages.", 403) } as const;
  }
  const stall = await loadChatStall(access.admin, { storeId: id });
  const thread = stall ? await loadThread(access.admin, threadId, id) : null;
  if (!stall || !thread) return { refused: refuse("This chat was not found.", 404) } as const;
  return {
    admin: access.admin,
    stall,
    thread,
    email: access.user.email ?? null,
    userId: access.user.id,
    memberRole: access.memberRole,
  } as const;
}

export async function GET(_request: NextRequest, props: Props) {
  try {
    const open = await openChat(props);
    if ("refused" in open) return open.refused;
    return reply({ chat: await chatView(open.admin, open.stall, open.thread, "seller") });
  } catch (err) {
    return chatFailure(err);
  }
}

export async function POST(request: NextRequest, props: Props) {
  try {
    const open = await openChat(props);
    if ("refused" in open) return open.refused;
    const { admin, stall, thread, email, userId, memberRole } = open;
    const body = await readBody(request);
    await runChatAction(admin, { stall, thread, role: "seller", reporterEmail: email }, body);
    await recordStallAudit(admin, {
      storeId: stall.id,
      actorUserId: userId,
      actorEmail: email,
      actorRole: memberRole,
      area: "Messages",
      entityId: thread.id,
      summary: `Seller chat action: ${String(body.action || "message")}`,
    });
    return reply({ chat: await chatView(admin, stall, thread, "seller") });
  } catch (err) {
    return chatFailure(err);
  }
}
