import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { recordStallAudit, sendStallMemberRemovedEmails } from "@/lib/stalls/members";

type Props = { params: Promise<{ id: string; memberId: string }> };

/**
 * DELETE /api/dashboard/stores/[id]/stall-members/[memberId]
 * Owner-only. Immediately revokes a co-owner's access and emails both people.
 */
export async function DELETE(_request: NextRequest, props: Props) {
  const { id: storeId, memberId } = await props.params;
  if (!isUuid(storeId) || !isUuid(memberId)) {
    return NextResponse.json({ error: "Team member not found." }, { status: 404 });
  }

  const access = await assertStoreOwnerOrAdmin(storeId);
  if ("error" in access) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (access.memberRole !== "owner") {
    return NextResponse.json(
      { error: "Only the stall owner can remove co-owners." },
      { status: 403 }
    );
  }

  const { data: revoked, error } = await access.admin
    .from("stall_members")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("id", memberId)
    .eq("store_id", storeId)
    .eq("role", "co_owner")
    .eq("status", "active")
    .select("id, user_id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not remove this co-owner." }, { status: 500 });
  }
  if (!revoked) {
    return NextResponse.json({ error: "Active co-owner not found." }, { status: 404 });
  }

  const [{ data: store }, { data: coUser }] = await Promise.all([
    access.admin.from("stores").select("name, stall_upgrade").eq("id", storeId).maybeSingle(),
    access.admin.auth.admin.getUserById(revoked.user_id).catch(() => ({ data: { user: null } })),
  ]);

  const coOwnerEmail = coUser.user?.email?.trim().toLowerCase() ?? null;
  const ownerEmail = access.user.email?.trim().toLowerCase() ?? null;

  await sendStallMemberRemovedEmails({
    eventId: `${revoked.id}-${Date.now()}`,
    stallName: store?.name || (store?.stall_upgrade ? "the store" : "the stall"),
    upgraded: Boolean(store?.stall_upgrade),
    coOwnerEmail,
    ownerEmail,
    leftBySelf: false,
  });
  await recordStallAudit(access.admin, {
    storeId,
    actorUserId: access.user.id,
    actorEmail: ownerEmail,
    actorRole: "owner",
    area: "Team",
    entityId: revoked.id,
    summary: `Removed co-owner ${coOwnerEmail ?? revoked.user_id}`,
  });

  return NextResponse.json({ success: true });
}
