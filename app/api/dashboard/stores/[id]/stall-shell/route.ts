import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { stallScreensStore } from "@/lib/stalls/upgraded";
import { coOwnerItemRoom } from "@/lib/stalls/coOwnerItemRoom";

type Props = { params: Promise<{ id: string }> };

/**
 * The few stall fields the dashboard frame needs, for a co-owner. An owner reads their stall
 * straight from the database in the browser; a co-owner cannot (they have no table access), so the
 * frame asks here. Explicit columns only: no payout, billing or contact details.
 */
const SHELL_COLUMNS = [
  "id",
  "name",
  "subdomain",
  "custom_storefront_url",
  "lane",
  "branding",
  "current_plan_name",
  "plan_source",
  "gifted_until",
  "unlimited_items",
  "buyer_protection_enabled",
  "country",
  "stall_shipping_config",
  "public_status",
  "created_at",
  "stall_upgrade",
].join(", ");

export async function GET(_request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  if (!isUuid(storeId)) return NextResponse.json({ error: "Stall not found." }, { status: 404 });

  const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
  if ("error" in access) return NextResponse.json({ error: access.error }, { status: access.status });
  if (access.memberRole !== "co_owner") {
    return NextResponse.json({ error: "Only a co-owner uses this." }, { status: 403 });
  }

  const { data: row } = await access.admin.from("stores").select(SHELL_COLUMNS).eq("id", storeId).maybeSingle();
  // A co-owner of a stall that became a store keeps the stall screens.
  const store = stallScreensStore(row as never);
  if (!store) {
    return NextResponse.json({ error: "This is not a stall." }, { status: 404 });
  }
  const room = await coOwnerItemRoom(access.admin, storeId, row as never);
  return NextResponse.json({ role: "co_owner", store: room ? { ...(store as object), item_room: room } : store });
}
