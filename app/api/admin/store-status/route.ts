import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import {
  publishStore,
  disableStore,
  enableStore,
  updateStoreStatus,
} from "@/lib/stores/publishStore";
import type { StoreStatus } from "@/types/database";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .single();

    if (!profile?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const {
      storeId,
      action,
      notes,
      trialEndDate,
      mode,
      pauseReason,
      pauseNotePrivate,
      publicNoticeCopy,
      scheduledResumeAt,
      confirmSubdomain,
    } = await request.json();

    if (!storeId || !action) {
      return NextResponse.json(
        { error: "storeId and action are required" },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const lifecycleActions = ["pause", "resume", "trash", "restore"];
    const lifecycleStore = lifecycleActions.includes(action)
      ? await adminClient.from("stores").select("id, public_status, billing_status").eq("id", storeId).maybeSingle()
      : null;
    if (lifecycleStore?.error) throw lifecycleStore.error;
    if (lifecycleStore && !lifecycleStore.data) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }
    const publicStatus = lifecycleStore?.data?.public_status;
    if (
      ((action === "pause" || action === "trash") && publicStatus === "trashed") ||
      (action === "restore" && publicStatus !== "trashed") ||
      (action === "resume" && publicStatus !== "paused_full" && publicStatus !== "paused_checkout")
    ) {
      return NextResponse.json({ error: "This action is unavailable for the current store status." }, { status: 409 });
    }

    const updateLifecycle = async (fields: Record<string, unknown>) => {
      let update = adminClient.from("stores").update(fields).eq("id", storeId);
      update = publicStatus == null ? update.is("public_status", null) : update.eq("public_status", publicStatus);
      const { data, error } = await update.select("id").maybeSingle();
      if (error) throw error;
      return data ? null : NextResponse.json(
        { error: "The store status changed. Refresh the page and try again." },
        { status: 409 }
      );
    };
    const billingSuspended = lifecycleStore?.data?.billing_status === "suspended";

    const writeAudit = async (
      auditAction: string,
      reason?: string | null,
      metadata: Record<string, unknown> = {},
      outcome: "success" | "failed" | "partial" = "success"
    ) => {
      await adminClient.from("admin_audit_logs").insert({
        actor_id: user.id,
        site_id: storeId,
        action: auditAction,
        reason: reason ?? null,
        metadata,
        outcome,
      });
    };

    switch (action) {
      case "publish":
        await publishStore(adminClient, storeId, user.id);
        break;

      case "disable":
        await disableStore(adminClient, storeId, user.id, notes);
        break;

      case "enable":
        await enableStore(adminClient, storeId, user.id);
        break;

      case "pause": {
        if (mode !== "full" && mode !== "checkout") {
          return NextResponse.json({ error: "Choose a valid pause mode." }, { status: 400 });
        }
        const nextPublicStatus = mode === "checkout" ? "paused_checkout" : "paused_full";
        const conflict = await updateLifecycle({
          public_status: nextPublicStatus,
          is_disabled: billingSuspended || nextPublicStatus === "paused_full",
          pause_reason: pauseReason || "maintenance",
          pause_note_private: pauseNotePrivate || null,
          public_notice_copy: publicNoticeCopy || null,
          paused_at: new Date().toISOString(),
          paused_by: user.id,
          scheduled_resume_at: scheduledResumeAt || null,
        });

        if (conflict) return conflict;
        await writeAudit(nextPublicStatus, pauseReason, {
          mode,
          scheduledResumeAt: scheduledResumeAt || null,
        });
        break;
      }

      case "resume": {
        const conflict = await updateLifecycle({
          public_status: "active",
          is_disabled: billingSuspended,
          pause_reason: null,
          pause_note_private: null,
          public_notice_copy: null,
          paused_at: null,
          paused_by: null,
          scheduled_resume_at: null,
        });

        if (conflict) return conflict;
        await writeAudit("resume", notes);
        break;
      }

      case "trash": {
        const now = new Date();
        const purgeAfter = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
        const conflict = await updateLifecycle({
          public_status: "trashed",
          is_disabled: true,
          trashed_at: now.toISOString(),
          trashed_by: user.id,
          purge_after: purgeAfter,
        });

        if (conflict) return conflict;
        await writeAudit("trash", notes, { purge_after: purgeAfter });
        break;
      }

      case "restore": {
        const conflict = await updateLifecycle({
          public_status: "active",
          is_disabled: billingSuspended,
          trashed_at: null,
          trashed_by: null,
          purge_after: null,
          pause_reason: null,
          pause_note_private: null,
          public_notice_copy: null,
          paused_at: null,
          paused_by: null,
          scheduled_resume_at: null,
        });

        if (conflict) return conflict;
        await writeAudit("restore", notes);
        break;
      }

      case "permanent_delete": {
        const { data: storeRow, error: storeFetchErr } = await adminClient
          .from("stores")
          .select("id, name, subdomain, owner_id")
          .eq("id", storeId)
          .single();

        if (storeFetchErr || !storeRow) {
          return NextResponse.json({ error: "Store not found" }, { status: 404 });
        }

        if (!confirmSubdomain || confirmSubdomain !== storeRow.subdomain) {
          return NextResponse.json(
            { error: `Type "${storeRow.subdomain}" to confirm permanent deletion.` },
            { status: 400 }
          );
        }

        const { data: purgeJob } = await adminClient
          .from("site_purge_jobs")
          .insert({
            site_id: storeRow.id,
            subdomain: storeRow.subdomain,
            status: "running",
            attempts: 1,
          })
          .select("id")
          .single();

        // Preserve order financial history before removing store
        await adminClient
          .from("orders")
          .update({
            store_snapshot: {
              id: storeRow.id,
              name: storeRow.name,
              subdomain: storeRow.subdomain,
              owner_id: storeRow.owner_id,
            },
            site_deleted_at: new Date().toISOString(),
          })
          .eq("store_id", storeId);

        // Clean up child tables (keep orders history with snapshot)
        const childTables = [
          "store_domains",
          "store_pages",
          "products",
          "categories",
          "discounts",
          "shipping_methods",
          "customers",
        ];
        for (const table of childTables) {
          await adminClient.from(table).delete().eq("store_id", storeId);
        }

        const { error: delStoreErr } = await adminClient
          .from("stores")
          .delete()
          .eq("id", storeId);

        if (delStoreErr) {
          if (purgeJob?.id) {
            await adminClient
              .from("site_purge_jobs")
              .update({ status: "failed", last_error: delStoreErr.message })
              .eq("id", purgeJob.id);
          }
          await writeAudit("permanent_delete", notes, { subdomain: storeRow.subdomain }, "failed");
          throw delStoreErr;
        }

        if (purgeJob?.id) {
          await adminClient
            .from("site_purge_jobs")
            .update({ status: "completed", completed_at: new Date().toISOString() })
            .eq("id", purgeJob.id);
        }

        await writeAudit("permanent_delete", notes, { subdomain: storeRow.subdomain }, "success");
        break;
      }

      case "extend_trial":
        if (!trialEndDate) {
          return NextResponse.json(
            { error: "trialEndDate is required for extend_trial" },
            { status: 400 }
          );
        }
        await adminClient
          .from("stores")
          .update({ trial_ends_at: trialEndDate })
          .eq("id", storeId);

        // Also update billing settings table trial date
        await adminClient
          .from("store_billing_settings")
          .update({ trial_end: trialEndDate })
          .eq("store_id", storeId);

        const { logStoreAction } = await import("@/lib/admin/logStoreAction");
        await logStoreAction(adminClient, {
          store_id: storeId,
          action: "trial_extended",
          details: { new_trial_end: trialEndDate, notes },
          performed_by: user.id,
        });
        break;

      default: {
        const validStatuses: StoreStatus[] = [
          "draft",
          "vision_submitted",
          "building",
          "review_ready",
          "live",
          "maintenance",
          "disabled",
        ];
        if (validStatuses.includes(action as StoreStatus)) {
          await updateStoreStatus(
            adminClient,
            storeId,
            action as StoreStatus,
            user.id,
            notes
          );
        } else {
          return NextResponse.json(
            { error: `Unknown action: ${action}` },
            { status: 400 }
          );
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
