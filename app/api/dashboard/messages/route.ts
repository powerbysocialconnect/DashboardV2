import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import {
  MessageLimitError,
  MessageValidationError,
  assertThreadAccess,
  getThreadUsage,
  listThread,
  markRead,
  postMessage,
} from "@/lib/messages/projectNotes";
import { resolveOwnerSite } from "@/lib/dashboard/ownerSitesServer";
import { sendMessageNotificationEmail } from "@/lib/messages/notify";

async function resolveMerchantContext(userId: string, requestedStoreId?: string | null) {
  const admin = createAdminClient();
  // No store named: the owner's active site. Never the admin's client here,
  // because admins reply from /admin.
  const { site, sites } = await resolveOwnerSite(userId, admin);
  const storeId = requestedStoreId ?? site?.id ?? null;
  const { data: store } = storeId
    ? await admin
        .from("stores")
        .select("id, name, subdomain, owner_id, current_plan_name, contact_email")
        .eq("owner_id", userId)
        .neq("public_status", "trashed")
        .eq("id", storeId)
        .maybeSingle()
    : { data: null };

  let visionFormId: string | null = null;
  if (store?.subdomain) {
    const { data: vf } = await admin
      .from("vision_forms")
      .select("id")
      .eq("subdomain", store.subdomain)
      .limit(1)
      .maybeSingle();
    visionFormId = vf?.id ?? null;
  }
  if (!visionFormId) {
    // Skip a form that belongs to another of this owner's sites: its messages
    // must not show up here.
    const otherSites = new Set(sites.filter((s) => s.id !== store?.id).map((s) => s.subdomain));
    const { data: forms } = await admin
      .from("vision_forms")
      .select("id, subdomain")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    visionFormId = forms?.find((f: { subdomain: string | null }) => !f.subdomain || !otherSites.has(f.subdomain))?.id ?? null;
  }

  return { admin, store, visionFormId };
}

export async function GET(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const storeIdParam = req.nextUrl.searchParams.get("storeId");
    const { admin, store, visionFormId } = await resolveMerchantContext(user.id, storeIdParam);

    if (!store && !visionFormId) {
      return NextResponse.json({ notes: [], usage: null, storeId: null, visionFormId: null });
    }

    const access = await assertThreadAccess(admin, user.id, false, {
      storeId: store?.id ?? null,
      visionFormId,
    });
    if (!access.allowed) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const entitlements = store
      ? await getStoreEntitlements(admin, store.id, store.current_plan_name)
      : null;
    const planName = entitlements?.planSlug || store?.current_plan_name || null;

    const [notes, usage] = await Promise.all([
      listThread(admin, { storeId: store?.id ?? null, visionFormId }),
      getThreadUsage(admin, {
        storeId: store?.id ?? null,
        visionFormId,
        planName,
      }),
    ]);

    return NextResponse.json({
      storeId: store?.id ?? null,
      storeName: store?.name ?? null,
      visionFormId,
      notes,
      usage,
    });
  } catch (err: any) {
    console.error("GET /api/dashboard/messages error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load messages" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const message = String(body?.message || "");
    const attachmentUrl = body?.attachmentUrl ? String(body.attachmentUrl) : null;
    const isUrgent = Boolean(body?.isUrgent);
    const requestedStoreId = body?.storeId ? String(body.storeId) : null;

    const { admin, store, visionFormId } = await resolveMerchantContext(
      user.id,
      requestedStoreId
    );

    if (!store && !visionFormId) {
      return NextResponse.json({ error: "No store or project thread found" }, { status: 404 });
    }

    const access = await assertThreadAccess(admin, user.id, false, {
      storeId: store?.id ?? null,
      visionFormId,
    });
    if (!access.allowed) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const entitlements = store
      ? await getStoreEntitlements(admin, store.id, store.current_plan_name)
      : null;
    const planName = entitlements?.planSlug || store?.current_plan_name || null;

    const result = await postMessage(admin, {
      storeId: store?.id ?? null,
      visionFormId,
      senderId: user.id,
      senderRole: "customer",
      message,
      attachmentUrl,
      isUrgent,
      planName,
    });

    const adminEmail =
      process.env.ADMIN_NOTIFICATION_EMAIL || "support@pixeocommerce.com";
    const storeLabel = store ? `${store.name} (${store.subdomain})` : `User ${user.email || user.id}`;
    await sendMessageNotificationEmail({
      to: adminEmail,
      subject: `${isUrgent ? "[URGENT] " : ""}New message from ${storeLabel}`,
      text: `Store: ${storeLabel}\nSender: ${user.email || user.id}\n\n${message}`,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    if (err instanceof MessageLimitError) {
      return NextResponse.json(err.toJSON(), { status: err.status });
    }
    if (err instanceof MessageValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/dashboard/messages error:", err);
    return NextResponse.json({ error: err?.message || "Failed to send message" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const requestedStoreId = body?.storeId ? String(body.storeId) : null;
    const noteId = body?.noteId ? String(body.noteId) : undefined;

    const admin = createAdminClient();

    if (noteId) {
      const { data: note } = await admin
        .from("project_notes")
        .select("id, store_id, vision_form_id")
        .eq("id", noteId)
        .maybeSingle();
      if (!note) {
        return NextResponse.json({ error: "Note not found" }, { status: 404 });
      }
      const access = await assertThreadAccess(admin, user.id, false, {
        storeId: note.store_id,
        visionFormId: note.vision_form_id,
      });
      if (!access.allowed) {
        return NextResponse.json({ error: access.error || "Forbidden" }, { status: access.status });
      }
      await markRead(admin, {
        noteId,
        readerRole: "customer",
      });
      return NextResponse.json({ ok: true });
    }

    const { store, visionFormId } = await resolveMerchantContext(
      user.id,
      requestedStoreId
    );
    if (!store && !visionFormId) {
      return NextResponse.json({ ok: true });
    }

    await markRead(admin, {
      storeId: store?.id ?? null,
      visionFormId,
      readerRole: "customer",
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("PATCH /api/dashboard/messages error:", err);
    return NextResponse.json({ error: err?.message || "Failed to mark read" }, { status: 500 });
  }
}
