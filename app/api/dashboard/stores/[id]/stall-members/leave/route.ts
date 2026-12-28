import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { recordStallAudit, sendStallMemberRemovedEmails } from "@/lib/stalls/members";

type Props = { params: Promise<{ id: string }> };

/**
 * POST /api/dashboard/stores/[id]/stall-members/leave
 * Lets an active co-owner leave a stall on their own and notifies both people.
 */
export async function POST(_request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  if (!isUuid(storeId)) {
    return NextResponse.json({ error: "Stall not found." }, { status: 404 });
  }

  const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
  if ("error" in access) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (access.memberRole !== "co_owner") {
    return NextResponse.json(
      { error: "Only a co-owner can leave a stall." },
      { status: 400 }
    );
  }

  const { data: revoked, error } = await access.admin
    .from("stall_members")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("store_id", storeId)
    .eq("user_id", access.user.id)
    .eq("role", "co_owner")
    .eq("status", "active")
    .select("id")
    .maybeSingle();

  if (error || !revoked) {
    return NextResponse.json({ error: "Could not leave this stall." }, { status: 500 });
  }

  const [{ data: store }, { data: ownerUser }] = await Promise.all([
    access.admin.from("stores").select("name, owner_id, stall_upgrade").eq("id", storeId).maybeSingle(),
    access.store.owner_id
      ? access.admin.auth.admin.getUserById(access.store.owner_id).catch(() => ({ data: { user: null } }))
      : Promise.resolve({ data: { user: null } }),
  ]);

  const coOwnerEmail = access.user.email?.trim().toLowerCase() ?? null;
  const ownerEmail = ownerUser.user?.email?.trim().toLowerCase() ?? null;

  await sendStallMemberRemovedEmails({
    eventId: `leave-${revoked.id}-${Date.now()}`,
    stallName: store?.name || (store?.stall_upgrade ? "the store" : "the stall"),
    upgraded: Boolean(store?.stall_upgrade),
    coOwnerEmail,
    ownerEmail,
    leftBySelf: true,
  });
  await recordStallAudit(access.admin, {
    storeId,
    actorUserId: access.user.id,
    actorEmail: coOwnerEmail,
    actorRole: "co_owner",
    area: "Team",
    entityId: revoked.id,
    summary: `Co-owner ${coOwnerEmail ?? access.user.id} left the stall`,
  });

  return NextResponse.json({ success: true });
}
