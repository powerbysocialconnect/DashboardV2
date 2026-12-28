import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { checkStallRateLimit, extractClientIp } from "@/lib/stalls/rateLimit";
import {
  hashInviteToken,
  recordStallAudit,
  sendStallInviteAcceptedEmails,
} from "@/lib/stalls/members";

/**
 * POST /api/stalls/invites/accept
 * Authenticated user accepts a single-use co-owner invite token.
 * Zero trust of client user_id or stall_id: identity comes from Supabase session and token hash.
 */
export async function POST(request: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !user.email) {
    return NextResponse.json(
      { error: "Sign in with the invited email address to accept this invite." },
      { status: 401 }
    );
  }

  // An unverified sign-up using the invited address plus a leaked link must not be able to join.
  if (!user.email_confirmed_at) {
    return NextResponse.json(
      {
        error: "Confirm your email address first, then open the invite link again.",
        code: "EMAIL_NOT_CONFIRMED",
      },
      { status: 403 }
    );
  }

  const admin = createAdminClient();
  const allowed = await checkStallRateLimit(
    admin,
    `stall-invite-accept:${user.id}:${extractClientIp(request)}`,
    15,
    900,
    { failClosedInProd: true }
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a moment and try again." },
      { status: 429 }
    );
  }

  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const rawToken = typeof body?.token === "string" ? body.token.trim() : "";
  if (rawToken.length < 16 || rawToken.length > 256) {
    return NextResponse.json({ error: "This invite link is not valid." }, { status: 400 });
  }

  const tokenHash = hashInviteToken(rawToken);
  const { data: rpcRes, error: rpcErr } = await admin.rpc("accept_stall_invite_atomic", {
    p_token_hash: tokenHash,
    p_user_id: user.id,
    p_user_email: user.email.trim().toLowerCase(),
  });

  if (rpcErr || !rpcRes || typeof rpcRes !== "object") {
    return NextResponse.json({ error: "Could not accept this invite." }, { status: 500 });
  }

  const outcome = rpcRes as {
    ok?: boolean;
    code?: string;
    store_id?: string;
    invite_id?: string;
    invited_by?: string;
  };

  if (!outcome.ok) {
    const messages: Record<string, { msg: string; status: number }> = {
      INVALID_INVITE: { msg: "This invite link is not valid.", status: 404 },
      INVITE_REVOKED: { msg: "This invite was cancelled by the stall owner.", status: 410 },
      INVITE_ALREADY_USED: { msg: "This invite has already been used.", status: 409 },
      INVITE_EXPIRED: { msg: "This invite has expired. Ask the stall owner for a new one.", status: 410 },
      EMAIL_MISMATCH: {
        msg: "Sign in with the email address that received this invite.",
        status: 403,
      },
      ALREADY_OWNER: { msg: "You are already the owner of this stall.", status: 400 },
      SEAT_LIMIT_REACHED: {
        msg: "This stall has reached its co-owner limit.",
        status: 403,
      },
    };
    const mapped = messages[outcome.code ?? ""] ?? { msg: "Could not accept this invite.", status: 400 };
    return NextResponse.json({ error: mapped.msg, code: outcome.code }, { status: mapped.status });
  }

  const storeId = outcome.store_id!;
  const [{ data: store }, { data: ownerUser }] = await Promise.all([
    admin.from("stores").select("id, name, subdomain, owner_id, stall_upgrade").eq("id", storeId).maybeSingle(),
    outcome.invited_by
      ? admin.auth.admin.getUserById(outcome.invited_by).catch(() => ({ data: { user: null } }))
      : Promise.resolve({ data: { user: null } }),
  ]);

  const coOwnerEmail = user.email.trim().toLowerCase();
  const ownerEmail = ownerUser.user?.email?.trim().toLowerCase() ?? null;

  await sendStallInviteAcceptedEmails({
    inviteId: outcome.invite_id!,
    stallName: store?.name || (store?.stall_upgrade ? "the store" : "the stall"),
    upgraded: Boolean(store?.stall_upgrade),
    coOwnerEmail,
    ownerEmail,
  });
  await recordStallAudit(admin, {
    storeId,
    actorUserId: user.id,
    actorEmail: coOwnerEmail,
    actorRole: "co_owner",
    area: "Team",
    entityId: outcome.invite_id ?? null,
    summary: `${coOwnerEmail} accepted co-owner invite`,
  });

  return NextResponse.json({
    success: true,
    storeId,
    stallName: store?.name ?? null,
    upgraded: Boolean(store?.stall_upgrade),
    subdomain: store?.subdomain ?? null,
  });
}
