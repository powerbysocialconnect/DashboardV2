import { NextRequest } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { chatFailure, refuse, reply } from "@/lib/stalls/chatHttp";
import { loadChatStall, sellerThreads, sellerUnreadCount } from "@/lib/stalls/messaging";

type Props = { params: Promise<{ id: string }> };

/** GET: the stall's chats, newest first. `?count=1` returns only the number needing attention. */
export async function GET(request: NextRequest, props: Props) {
  try {
    const { id } = await props.params;
    if (!isUuid(id)) return refuse("Stall not found.", 404);
    const access = await assertStoreOwnerOrAdmin(id, undefined, { allowCoOwner: true });
    if ("error" in access) return refuse(access.error ?? "Not allowed.", access.status ?? 403);
    if (access.memberRole !== "owner" && access.memberRole !== "co_owner") {
      return refuse("Only the stall owner or a co-owner can view buyer messages.", 403);
    }
    if (!(await loadChatStall(access.admin, { storeId: id }))) return refuse("This is not a stall.", 404);
    if (request.nextUrl.searchParams.get("count")) {
      return reply({ count: await sellerUnreadCount(access.admin, id) });
    }
    return reply({ threads: await sellerThreads(access.admin, id) });
  } catch (err) {
    return chatFailure(err);
  }
}
