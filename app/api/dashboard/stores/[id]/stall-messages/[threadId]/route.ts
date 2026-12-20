import { NextRequest } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { chatFailure, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { runChatAction } from "@/lib/stalls/chatActions";
import { chatView, loadChatStall, loadThread } from "@/lib/stalls/messaging";

type Props = { params: Promise<{ id: string; threadId: string }> };

async function openChat(props: Props) {
  const { id, threadId } = await props.params;
  if (!isUuid(id)) return { refused: refuse("Stall not found.", 404) } as const;
  const access = await assertStoreOwnerOrAdmin(id);
  if ("error" in access) return { refused: refuse(access.error ?? "Not allowed.", access.status ?? 403) } as const;
  if (access.store.owner_id !== access.user.id) {
    return { refused: refuse("Only the stall owner can view or reply to buyer messages.", 403) } as const;
  }
  const stall = await loadChatStall(access.admin, { storeId: id });
  const thread = stall ? await loadThread(access.admin, threadId, id) : null;
  if (!stall || !thread) return { refused: refuse("This chat was not found.", 404) } as const;
  return { admin: access.admin, stall, thread, email: access.user.email ?? null } as const;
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
    const { admin, stall, thread, email } = open;
    await runChatAction(admin, { stall, thread, role: "seller", reporterEmail: email }, await readBody(request));
    return reply({ chat: await chatView(admin, stall, thread, "seller") });
  } catch (err) {
    return chatFailure(err);
  }
}
