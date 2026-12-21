import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { recordStallAudit } from "@/lib/stalls/members";

type Props = { params: Promise<{ id: string; inviteId: string }> };

/**
 * DELETE /api/dashboard/stores/[id]/stall-members/invites/[inviteId]
 * Owner-only. Revokes a pending co-owner invite so its link can no longer be used.
 */
export async function DELETE(_request: NextRequest, props: Props) {
  const { id: storeId, inviteId } = await props.params;
  if (!isUuid(storeId) || !isUuid(inviteId)) {
    return NextResponse.json({ error: "Invite not found." }, { status: 404 });
  }

  const access = await assertStoreOwnerOrAdmin(storeId);
  if ("error" in access) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (access.memberRole !== "owner") {
    return NextResponse.json(
      { error: "Only the stall owner can cancel invites." },
      { status: 403 }
    );
  }

  const { data: revoked, error } = await access.admin
    .from("stall_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId)
    .eq("store_id", storeId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select("id, email_normalized")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not cancel this invite." }, { status: 500 });
  }
  if (!revoked) {
    return NextResponse.json({ error: "Pending invite not found." }, { status: 404 });
  }

  await recordStallAudit(access.admin, {
    storeId,
    actorUserId: access.user.id,
    actorEmail: access.user.email ?? null,
    actorRole: "owner",
    area: "Team",
    entityId: inviteId,
    summary: `Cancelled invite for ${revoked.email_normalized}`,
  });

  return NextResponse.json({ success: true });
}
