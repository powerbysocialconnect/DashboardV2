import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { stallCoOwnerSeatLimit } from "@/lib/stalls/plans";
import { stallScreensStore } from "@/lib/stalls/upgraded";

type Props = { params: Promise<{ id: string }> };

/**
 * GET /api/dashboard/stores/[id]/stall-members
 * Lists the stall's team, seat counts, over-limit downgrade notice, pending invites (owner-only,
 * never exposing token_hash), and recent audit entries.
 */
export async function GET(_request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  if (!isUuid(storeId)) {
    return NextResponse.json({ error: "Stall not found." }, { status: 404 });
  }

  const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
  if ("error" in access) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (access.memberRole !== "owner" && access.memberRole !== "co_owner") {
    return NextResponse.json(
      { error: "Only the stall owner or a co-owner can view team members." },
      { status: 403 }
    );
  }

  const { data: store } = await access.admin
    .from("stores")
    .select("id, owner_id, name, lane, branding, current_plan_name, stall_upgrade")
    .eq("id", storeId)
    .maybeSingle();

  // A store that was a stall keeps its team and the seats of the stall plan it had.
  const stall = stallScreensStore(store);
  if (!store || !stall) {
    return NextResponse.json({ error: "This is not a stall." }, { status: 404 });
  }

  const seatLimit = stallCoOwnerSeatLimit(stall.current_plan_name);
  const nowIso = new Date().toISOString();

  const [membersRes, invitesRes, auditRes] = await Promise.all([
    access.admin
      .from("stall_members")
      .select("id, store_id, user_id, role, status, invited_by, created_at")
      .eq("store_id", storeId)
      .eq("status", "active")
      .order("created_at", { ascending: true }),
    access.memberRole === "owner"
      ? access.admin
          .from("stall_invites")
          .select("id, store_id, email_normalized, role, expires_at, created_at")
          .eq("store_id", storeId)
          .is("accepted_at", null)
          .is("revoked_at", null)
          .gt("expires_at", nowIso)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    access.admin
      .from("stall_audit_log")
      .select("id, actor_user_id, actor_email, actor_role, area, entity_id, summary, created_at")
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const rawMembers = (membersRes.data ?? []) as Array<{
    id: string;
    store_id: string;
    user_id: string;
    role: string;
    status: string;
    invited_by: string | null;
    created_at: string;
  }>;

  // Hydrate member emails from auth.users (never trusts client-supplied emails).
  const members = await Promise.all(
    rawMembers.map(async (m) => {
      const { data } = await access.admin.auth.admin.getUserById(m.user_id).catch(() => ({
        data: { user: null },
      }));
      return {
        ...m,
        email: data.user?.email ?? null,
      };
    })
  );

  const activeCoOwners = members.filter((m) => m.role === "co_owner").length;
  const pendingInvites = (invitesRes.data ?? []).length;

  return NextResponse.json({
    role: access.memberRole,
    seatLimit,
    activeCoOwners,
    pendingInvites,
    overSeatLimitNotice: activeCoOwners > seatLimit,
    members,
    invites: invitesRes.data ?? [],
    recentAudit: auditRes.data ?? [],
  });
}
