import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import {
  MessageValidationError,
  findStoreFormId,
  getLondonMonthWindow,
  getMessageLimitsForPlan,
  getThreadUsage,
  listThread,
  markRead,
  postMessage,
  type ProjectNoteRow,
} from "@/lib/messages/projectNotes";
import { sendReplyNotificationEmail } from "@/lib/messages/notify";

async function requireAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_admin) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user, admin };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if ("error" in auth) return auth.error;
    const { admin } = auth;

    const storeId = req.nextUrl.searchParams.get("storeId");
    const visionFormId = req.nextUrl.searchParams.get("visionFormId");

    if (storeId || visionFormId) {
      let linkedVfId = visionFormId;
      let storeMeta: any = null;

      if (storeId) {
        const { data: st } = await admin
          .from("stores")
          .select("id, name, subdomain, owner_id, current_plan_name, contact_email")
          .eq("id", storeId)
          .maybeSingle();
        storeMeta = st;
        linkedVfId = await findStoreFormId(admin, st, visionFormId);
      }

      const [notes, usage] = await Promise.all([
        listThread(admin, { storeId, visionFormId: linkedVfId }),
        getThreadUsage(admin, {
          storeId,
          visionFormId: linkedVfId,
          planName: storeMeta?.current_plan_name || null,
        }),
      ]);

      return NextResponse.json({
        store: storeMeta,
        visionFormId: linkedVfId,
        notes,
        usage,
      });
    }

    // List all threads for inbox
    const { monthStartIso } = getLondonMonthWindow();
    const [{ data: notes }, { data: stores }, { data: profiles }, { data: vfs }] =
      await Promise.all([
        admin.from("project_notes").select("*").is("stall_thread_id", null).order("created_at", { ascending: false }),
        admin
          .from("stores")
          .select("id, name, subdomain, owner_id, current_plan_name, contact_email, public_status")
          .neq("public_status", "trashed"),
        admin.from("profiles").select("id, email, subscription_plan"),
        admin.from("vision_forms").select("id, user_id, brand_name, subdomain, plan_name"),
      ]);

    const profileMap = new Map<string, { email?: string; subscription_plan?: string }>();
    for (const p of profiles || []) profileMap.set(p.id, p);

    const storeById = new Map<string, any>();
    const storeBySubdomain = new Map<string, any>();
    for (const s of stores || []) {
      storeById.set(s.id, s);
      if (s.subdomain) storeBySubdomain.set(s.subdomain, s);
    }

    const vfById = new Map<string, any>();
    for (const v of vfs || []) vfById.set(v.id, v);

    interface ThreadBucket {
      key: string;
      storeId: string | null;
      visionFormId: string | null;
      storeName: string;
      subdomain: string | null;
      ownerEmail: string | null;
      planName: string | null;
      notes: ProjectNoteRow[];
    }

    const buckets = new Map<string, ThreadBucket>();

    for (const raw of (notes || []) as ProjectNoteRow[]) {
      const vf = raw.vision_form_id ? vfById.get(raw.vision_form_id) : null;
      // A subdomain can pass to another owner. A form only joins a store of the same owner; otherwise its
      // notes stay their own thread, so a reply reaches the person who wrote them.
      const sameSubdomain = vf?.subdomain ? storeBySubdomain.get(vf.subdomain) : null;
      const store =
        (raw.store_id ? storeById.get(raw.store_id) : null) ||
        (vf?.user_id && sameSubdomain?.owner_id === vf.user_id ? sameSubdomain : null);
      const formId = !store || vf?.user_id === store.owner_id ? raw.vision_form_id || null : null;

      const key = store ? `store:${store.id}` : `vf:${raw.vision_form_id || raw.id}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        const ownerId = store?.owner_id || vf?.user_id;
        const prof = ownerId ? profileMap.get(ownerId) : null;
        bucket = {
          key,
          storeId: store?.id || null,
          visionFormId: formId,
          storeName: store?.name || vf?.brand_name || "Pre-Store Lead",
          subdomain: store?.subdomain || vf?.subdomain || null,
          ownerEmail: prof?.email || store?.contact_email || null,
          planName: store?.current_plan_name || vf?.plan_name || prof?.subscription_plan || null,
          notes: [],
        };
        buckets.set(key, bucket);
      }
      bucket.visionFormId ??= formId;
      bucket.notes.push(raw);
    }

    const threads = Array.from(buckets.values()).map((b) => {
      const latest = b.notes[0]; // notes are ordered desc
      const unreadCount = b.notes.filter(
        (n) => n.sender_role === "customer" && !n.is_read
      ).length;
      const hasUrgent = b.notes.some(
        (n) =>
          n.sender_role === "customer" &&
          !n.is_read &&
          (Boolean(n.is_urgent) || (n.message || "").startsWith("[URGENT]"))
      );
      const monthUsed = b.notes.filter(
        (n) => n.sender_role === "customer" && n.created_at >= monthStartIso
      ).length;
      const limits = getMessageLimitsForPlan(b.planName);

      return {
        key: b.key,
        storeId: b.storeId,
        visionFormId: b.visionFormId,
        storeName: b.storeName,
        subdomain: b.subdomain,
        ownerEmail: b.ownerEmail,
        planKey: limits.planKey,
        used: monthUsed,
        limit: limits.messages,
        unreadCount,
        hasUrgent,
        lastMessage: latest?.message || "",
        lastSenderRole: latest?.sender_role || "customer",
        lastAt: latest?.created_at || "",
      };
    });

    threads.sort((a, b) => {
      if (a.hasUrgent !== b.hasUrgent) return a.hasUrgent ? -1 : 1;
      if ((a.unreadCount > 0) !== (b.unreadCount > 0)) return a.unreadCount > 0 ? -1 : 1;
      return b.lastAt.localeCompare(a.lastAt);
    });

    return NextResponse.json({ threads });
  } catch (err: any) {
    console.error("GET /api/admin/messages error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load inbox" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if ("error" in auth) return auth.error;
    const { admin, user } = auth;

    const body = await req.json();
    const storeId = body?.storeId ? String(body.storeId) : null;
    let visionFormId = body?.visionFormId ? String(body.visionFormId) : null;
    const message = String(body?.message || "");
    const attachmentUrl = body?.attachmentUrl ? String(body.attachmentUrl) : null;

    if (!storeId && !visionFormId) {
      return NextResponse.json({ error: "Missing storeId or visionFormId" }, { status: 400 });
    }

    let planName: string | null = null;
    let recipientEmail: string | null = null;
    let storeName = "your PixeoCommerce project";

    if (storeId) {
      const { data: st } = await admin
        .from("stores")
        .select("name, subdomain, owner_id, current_plan_name, contact_email")
        .eq("id", storeId)
        .maybeSingle();
      visionFormId = visionFormId ? await findStoreFormId(admin, st, visionFormId) : null;
      if (st) {
        planName = st.current_plan_name;
        storeName = st.name;
        recipientEmail = st.contact_email;
        if (!recipientEmail && st.owner_id) {
          const { data: prof } = await admin
            .from("profiles")
            .select("email")
            .eq("id", st.owner_id)
            .maybeSingle();
          recipientEmail = prof?.email || null;
        }
      }
    } else if (visionFormId) {
      const { data: vf } = await admin
        .from("vision_forms")
        .select("brand_name, user_id, plan_name")
        .eq("id", visionFormId)
        .maybeSingle();
      if (vf) {
        planName = vf.plan_name;
        storeName = vf.brand_name || storeName;
        if (vf.user_id) {
          const { data: prof } = await admin
            .from("profiles")
            .select("email")
            .eq("id", vf.user_id)
            .maybeSingle();
          recipientEmail = prof?.email || null;
        }
      }
    }

    const result = await postMessage(admin, {
      storeId,
      visionFormId,
      senderId: user.id,
      senderRole: "admin",
      message,
      attachmentUrl,
      planName,
    });

    if (recipientEmail) {
      const { data: senderProfile } = await admin
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();
      const dashboardUrl = storeId
        ? "https://dashboard.pixeocommerce.com/dashboard/messages"
        : "https://www.pixeocommerce.com/dashboard";

      await sendReplyNotificationEmail({
        to: recipientEmail,
        storeName,
        message,
        createdAt: result?.note?.created_at,
        senderName: senderProfile?.full_name || "The PixeoCommerce team",
        attachmentUrl,
        dashboardUrl,
        idempotencyKey: result?.note?.id ? `reply-${result.note.id}` : undefined,
      });
    }

    return NextResponse.json(result);
  } catch (err: any) {
    if (err instanceof MessageValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/admin/messages error:", err);
    return NextResponse.json({ error: err?.message || "Failed to post reply" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if ("error" in auth) return auth.error;
    const { admin } = auth;

    const body = await req.json().catch(() => ({}));
    const storeId = body?.storeId ? String(body.storeId) : null;
    let visionFormId = body?.visionFormId ? String(body.visionFormId) : null;
    const noteId = body?.noteId ? String(body.noteId) : undefined;

    if (storeId && visionFormId && !noteId) {
      const { data: st } = await admin.from("stores").select("subdomain, owner_id").eq("id", storeId).maybeSingle();
      visionFormId = await findStoreFormId(admin, st, visionFormId);
    }

    await markRead(admin, {
      storeId,
      visionFormId,
      noteId,
      readerRole: "admin",
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("PATCH /api/admin/messages error:", err);
    return NextResponse.json({ error: err?.message || "Failed to mark read" }, { status: 500 });
  }
}
