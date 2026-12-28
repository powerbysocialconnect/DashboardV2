import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { stallCoOwnerSeatLimit } from "@/lib/stalls/plans";
import { stallScreensStore } from "@/lib/stalls/upgraded";
import { checkStallRateLimit, extractClientIp } from "@/lib/stalls/rateLimit";
import {
  generateInviteToken,
  hashInviteToken,
  INVITE_EXPIRY_DAYS,
  normalizeInviteEmail,
  recordStallAudit,
  sendStallInviteEmails,
} from "@/lib/stalls/members";

type Props = { params: Promise<{ id: string }> };

/**
 * POST /api/dashboard/stores/[id]/stall-members/invites
 * Owner-only. Creates a single-use 7-day hashed invite token, enforcing tier seat limits
 * (Basic 0, Plus 1, Pro 3; active co-owners + pending invites count toward the cap).
 */
export async function POST(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  if (!isUuid(storeId)) {
    return NextResponse.json({ error: "Stall not found." }, { status: 404 });
  }

  const access = await assertStoreOwnerOrAdmin(storeId);
  if ("error" in access) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (access.memberRole !== "owner") {
    return NextResponse.json(
      { error: "Only the stall owner can invite co-owners." },
      { status: 403 }
    );
  }

  const allowed = await checkStallRateLimit(
    access.admin,
    `stall-invite:${storeId}:${extractClientIp(request)}`,
    15,
    3600,
    { failClosedInProd: true }
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many invites sent. Please wait a bit and try again." },
      { status: 429 }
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
  if (seatLimit <= 0) {
    return NextResponse.json(
      {
        error: "Co-owners are included with Stall Plus (1) and Stall Pro (3).",
        code: "PLAN_UPGRADE_REQUIRED",
        requiresUpgrade: true,
        requiredPlan: "Stall Plus",
      },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const inviteeEmail = normalizeInviteEmail(body?.email);
  if (!inviteeEmail) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const ownerEmail = access.user.email?.trim().toLowerCase() ?? null;
  if (ownerEmail && ownerEmail === inviteeEmail) {
    return NextResponse.json(
      { error: "You are already the owner of this stall." },
      { status: 400 }
    );
  }

  const rawToken = generateInviteToken();
  const tokenHash = hashInviteToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITE_EXPIRY_DAYS * 86_400_000).toISOString();

  const { data: rpcRes, error: rpcErr } = await access.admin.rpc("create_stall_invite_atomic", {
    p_store_id: storeId,
    p_email_normalized: inviteeEmail,
    p_token_hash: tokenHash,
    p_invited_by: access.user.id,
    p_expires_at: expiresAt,
    p_seat_limit: seatLimit,
  });

  if (rpcErr || !rpcRes || typeof rpcRes !== "object") {
    return NextResponse.json({ error: "Could not create this invite." }, { status: 500 });
  }

  const outcome = rpcRes as { ok?: boolean; code?: string; id?: string };
  if (!outcome.ok) {
    if (outcome.code === "ALREADY_INVITED") {
      return NextResponse.json(
        { error: "There is already an active invite for that email address.", code: outcome.code },
        { status: 409 }
      );
    }
    if (outcome.code === "SEAT_LIMIT_REACHED") {
      return NextResponse.json(
        {
          error: `Your plan allows up to ${seatLimit} co-owner ${seatLimit === 1 ? "seat" : "seats"} (including pending invites).`,
          code: outcome.code,
          requiresUpgrade: seatLimit < 3,
          ...(seatLimit < 3 ? { requiredPlan: "Stall Pro" } : {}),
        },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: "Could not create this invite.", code: outcome.code }, { status: 400 });
  }

  const inviteId = outcome.id!;
  await sendStallInviteEmails({
    inviteId,
    stallName: store.name || (store.stall_upgrade ? "your store" : "your stall"),
    upgraded: Boolean(store.stall_upgrade),
    inviteeEmail,
    ownerEmail,
    rawToken,
  });
  await recordStallAudit(access.admin, {
    storeId,
    actorUserId: access.user.id,
    actorEmail: ownerEmail,
    actorRole: "owner",
    area: "Team",
    entityId: inviteId,
    summary: `Invited ${inviteeEmail} as co-owner`,
  });

  return NextResponse.json(
    {
      invite: {
        id: inviteId,
        email_normalized: inviteeEmail,
        role: "co_owner",
        expires_at: expiresAt,
      },
    },
    { status: 201 }
  );
}
