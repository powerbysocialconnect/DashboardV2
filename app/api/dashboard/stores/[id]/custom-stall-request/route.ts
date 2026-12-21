import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { isStallStore } from "@/lib/stalls/plans";
import { checkStallRateLimit, extractClientIp } from "@/lib/stalls/rateLimit";
import {
  notifyFounderCustomStallRequest,
  parseCustomStallRequestInput,
} from "@/lib/stalls/customRequest";

type Props = { params: Promise<{ id: string }> };

const SELECT_COLUMNS =
  "id, store_id, contact_email, summary, budget_range, deadline, reference_urls, status, created_at, updated_at";

/**
 * GET /api/dashboard/stores/[id]/custom-stall-request
 * Lists this stall's submitted custom stall requests for the owner.
 */
export async function GET(_request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  if (!isUuid(storeId)) {
    return NextResponse.json({ error: "Stall not found." }, { status: 404 });
  }
  const access = await assertStoreOwnerOrAdmin(storeId);
  if ("error" in access) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (access.store.owner_id !== access.user.id && !access.isAdmin) {
    return NextResponse.json(
      { error: "Only the stall owner can view custom stall requests." },
      { status: 403 }
    );
  }

  const { data: requests, error } = await access.admin
    .from("stall_custom_requests")
    .select(SELECT_COLUMNS)
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json({ error: "Could not load your requests." }, { status: 500 });
  }
  return NextResponse.json({ requests: requests ?? [] });
}

/**
 * POST /api/dashboard/stores/[id]/custom-stall-request
 * Owner-only, rate-limited endpoint saving a custom stall inquiry to Supabase and emailing the founder.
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
  if (access.store.owner_id !== access.user.id) {
    return NextResponse.json(
      { error: "Only the stall owner can request a custom stall." },
      { status: 403 }
    );
  }

  const { data: store } = await access.admin
    .from("stores")
    .select("id, owner_id, name, subdomain, lane, branding, current_plan_name")
    .eq("id", storeId)
    .maybeSingle();

  if (!store || !isStallStore(store)) {
    return NextResponse.json({ error: "This is not a stall." }, { status: 404 });
  }

  const [storeAllowed, ipAllowed] = await Promise.all([
    checkStallRateLimit(access.admin, `custom-stall-req:store:${storeId}`, 3, 86_400, {
      failClosedInProd: true,
    }),
    checkStallRateLimit(access.admin, `custom-stall-req:ip:${extractClientIp(request)}`, 5, 3600, {
      failClosedInProd: true,
    }),
  ]);
  if (!storeAllowed || !ipAllowed) {
    return NextResponse.json(
      { error: "You have already sent recent custom stall requests. Please wait before sending another." },
      { status: 429 }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = parseCustomStallRequestInput(body, access.user.email ?? null);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { data: created, error } = await access.admin
    .from("stall_custom_requests")
    .insert({
      store_id: storeId,
      user_id: access.user.id,
      ...parsed.data,
      status: "new",
    })
    .select(SELECT_COLUMNS)
    .single();

  if (error || !created) {
    return NextResponse.json({ error: "Could not submit your request. Please try again." }, { status: 500 });
  }

  await notifyFounderCustomStallRequest({
    requestId: created.id,
    stallName: store.name || store.subdomain || "Stall",
    subdomain: store.subdomain || "",
    contactEmail: parsed.data.contact_email,
    budgetRange: parsed.data.budget_range,
    deadline: parsed.data.deadline,
    summary: parsed.data.summary,
    referenceUrls: parsed.data.reference_urls,
  });

  return NextResponse.json({ request: created }, { status: 201 });
}
