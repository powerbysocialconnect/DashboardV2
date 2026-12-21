import type { SupabaseClient, User } from "@supabase/supabase-js";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { refuse } from "@/lib/stalls/chatHttp";
import { loadIssue, type IssueRow } from "./data";
import { refuseCode } from "./http";

type Refusal = { error: ReturnType<typeof refuse> };
interface SellerAccess {
  admin: SupabaseClient;
  user: User;
   
  store: any;
  role: "seller" | "co_owner";
}

/** The stall or store's own people. PixeoCommerce staff use the admin page, so their word is never shown as the seller's. */
export async function sellerAccess(storeId: string): Promise<Refusal | SellerAccess> {
  if (!isUuid(storeId)) return { error: refuse("Store not found", 404) };
  const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
  if ("error" in access) return { error: refuse(access.error ?? "Forbidden", access.status) };
  if (access.memberRole === "admin") return { error: refuse("Use the admin page for refund requests.", 403) };
  const role: "seller" | "co_owner" = access.memberRole === "owner" ? "seller" : "co_owner";
  return { admin: access.admin, user: access.user, store: access.store, role };
}

export async function sellerIssue(storeId: string, requestId: string): Promise<Refusal | (SellerAccess & { issue: IssueRow })> {
  const access = await sellerAccess(storeId);
  if ("error" in access) return access;
  const issue = isUuid(requestId) ? await loadIssue(access.admin, requestId) : null;
  if (!issue || issue.store_id !== access.store.id) return { error: refuseCode("not_found") };
  return { ...access, issue };
}
