import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { isStallStore } from "@/lib/stalls/plans";
import {
  daysLeftOnSetupRequest,
  findActiveStallSetupRequest,
  isActiveStallSetupRequest,
  sanitizeSetupNotes,
  STALL_SETUP_METADATA_TYPE,
} from "@/lib/stalls/setupService";
import {
  getStallSetupPrice,
  loadOwnerStallHistory,
  loadStallSetupRequests,
} from "@/lib/stalls/setupServiceServer";

type Props = { params: Promise<{ id: string }> };

// Short-lived per-stall guard so two simultaneous clicks or tabs share one open Checkout Session.
const pendingSetupCheckout = new Map<string, Promise<{ url: string; sessionId: string }>>();

const fail = (error: string, status: number, code?: string) =>
  NextResponse.json({ error, ...(code ? { code } : {}) }, { status });

async function openSetupStall(storeId: string) {
  if (!isUuid(storeId)) return { error: fail("Stall not found.", 404) } as const;
  const access = await assertStoreOwnerOrAdmin(storeId);
  if ("error" in access) return { error: fail(access.error ?? "Not allowed.", access.status ?? 403) } as const;
  const { data: store } = await access.admin
    .from("stores")
    .select("id, name, subdomain, owner_id, lane")
    .eq("id", storeId)
    .maybeSingle();
  if (!store || !isStallStore(store)) return { error: fail("This is not a stall.", 404) } as const;
  return { access, store } as const;
}

/**
 * GET /api/dashboard/stores/[id]/stall-setup-service
 * Returns the Stripe setup price (never hardcoded), current/latest setup request,
 * and owner-visible "Changed by PixeoCommerce" history lines.
 */
export async function GET(_request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openSetupStall(storeId);
  if ("error" in opened) return opened.error;
  const { access, store } = opened;

  const [price, requests, history] = await Promise.all([
    getStallSetupPrice(stripe),
    loadStallSetupRequests(access.admin, storeId),
    loadOwnerStallHistory(access.admin, storeId),
  ]);

  const now = new Date();
  const active = findActiveStallSetupRequest(requests, now);
  const latest = active ?? requests[0] ?? null;

  return NextResponse.json({
    available: Boolean(price),
    price,
    isOwner: store.owner_id === access.user.id,
    request: latest
      ? {
          id: latest.id,
          status: latest.status,
          active: isActiveStallSetupRequest(latest, now),
          notes: latest.notes,
          paidAt: latest.paid_at,
          accessUntil: latest.access_until,
          daysLeft: daysLeftOnSetupRequest(latest, now),
          completedAt: latest.completed_at,
          closedAt: latest.closed_at,
        }
      : null,
    history,
  });
}

/**
 * POST /api/dashboard/stores/[id]/stall-setup-service
 * Owner books and pays for the Stall Setup Service via Stripe Checkout (platform account).
 */
export async function POST(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openSetupStall(storeId);
  if ("error" in opened) return opened.error;
  const { access, store } = opened;

  if (store.owner_id !== access.user.id) {
    return fail("Only the stall owner can book stall setup.", 403);
  }

  const price = await getStallSetupPrice(stripe);
  if (!price) {
    return fail("Stall setup booking is not available right now. Please try again later.", 503);
  }

  const existing = await loadStallSetupRequests(access.admin, storeId);
  if (findActiveStallSetupRequest(existing, new Date())) {
    return fail("You already have an active stall setup booking.", 409, "SETUP_ALREADY_ACTIVE");
  }

  const body = (await request.json().catch(() => ({}))) as { notes?: unknown };
  const notes = sanitizeSetupNotes(body?.notes);

  const { data: profile } = await access.admin
    .from("profiles")
    .select("stripe_customer_id, email")
    .eq("id", store.owner_id)
    .maybeSingle();

  const origin = request.nextUrl.origin;
  const inflight = pendingSetupCheckout.get(store.id);
  if (inflight) {
    try {
      const reused = await inflight;
      return NextResponse.json(reused);
    } catch {
      // Fall through to create a fresh session if the concurrent call failed.
    }
  }

  const createPromise = (async () => {
    // Deterministic 60-second Stripe idempotency key prevents double Checkout Sessions
    // across rapid clicks or multiple server instances.
    const bucket = Math.floor(Date.now() / 60_000);
    const notesHash = createHash("sha256").update(notes ?? "").digest("hex").slice(0, 12);
    const idempotencyKey = `stall-setup:${store.id}:${price.priceId}:${notesHash}:${bucket}`;
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        line_items: [{ price: price.priceId, quantity: 1 }],
        ...(profile?.stripe_customer_id
          ? { customer: profile.stripe_customer_id }
          : profile?.email || access.user.email
          ? { customer_email: profile?.email || access.user.email || undefined }
          : {}),
        metadata: {
          type: STALL_SETUP_METADATA_TYPE,
          store_id: store.id,
          owner_id: store.owner_id,
          ...(notes ? { notes: notes.slice(0, 480) } : {}),
        },
        success_url: `${origin}/dashboard/stall?setup_booked=1&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/dashboard/stall?setup_cancelled=1`,
      },
      { idempotencyKey }
    );

    if (!session.url) {
      throw new Error("STRIPE_SESSION_NO_URL");
    }

    return { url: session.url, sessionId: session.id };
  })();

  pendingSetupCheckout.set(store.id, createPromise);
  try {
    const result = await createPromise;
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    if (msg === "STRIPE_SESSION_NO_URL") {
      return fail("Could not start checkout. Please try again.", 502);
    }
    console.error("[stall-setup-service] checkout create failed:", msg);
    return fail("Could not start checkout. Nothing was charged. Please try again.", 502);
  } finally {
    if (pendingSetupCheckout.get(store.id) === createPromise) {
      pendingSetupCheckout.delete(store.id);
    }
  }
}

/**
 * PATCH /api/dashboard/stores/[id]/stall-setup-service
 * Owner ends admin editing access early ("Done, remove access") -> sets status to closed.
 */
export async function PATCH(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openSetupStall(storeId);
  if ("error" in opened) return opened.error;
  const { access, store } = opened;

  if (store.owner_id !== access.user.id) {
    return fail("Only the stall owner can end setup access.", 403);
  }

  const body = (await request.json().catch(() => ({}))) as { action?: unknown };
  if (body?.action !== "close") {
    return fail("Unsupported action.", 400);
  }

  const existing = await loadStallSetupRequests(access.admin, storeId);
  const active = findActiveStallSetupRequest(existing, new Date());
  if (!active) {
    return fail("No active setup access to end.", 404);
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await access.admin
    .from("stall_setup_requests")
    .update({
      status: "closed",
      closed_at: now,
      closed_by: access.user.id,
      updated_at: now,
    })
    .eq("id", active.id)
    .in("status", ["paid", "in_progress"])
    .select("id, status, access_until, closed_at")
    .maybeSingle();

  if (error || !updated) {
    return fail("Could not end setup access. Please try again.", 500);
  }

  await access.admin.from("store_admin_actions").insert({
    store_id: storeId,
    action_type: "stall_setup_closed_by_owner",
    action_details: {
      what: "Owner ended setup access early",
      request_id: active.id,
    },
    admin_user_id: access.user.id,
  });

  return NextResponse.json({
    ok: true,
    request: {
      id: updated.id,
      status: updated.status,
      active: false,
      accessUntil: updated.access_until,
      closedAt: updated.closed_at,
    },
  });
}
