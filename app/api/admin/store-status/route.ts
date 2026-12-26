import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import {
  publishStore,
  disableStore,
  enableStore,
  updateStoreStatus,
} from "@/lib/stores/publishStore";
import { stripe } from "@/lib/stripe";
import {
  BillingStopError,
  previewSiteDelete,
  releaseDeletedSite,
  resumeSiteSubscription,
  stopSiteSubscription,
} from "@/lib/billing/closeSiteSubscription";
import { resumeBookingsAddon, stopBookingsAddon } from "@/lib/billing/bookingsAddon";
import { needsPlanAfterRestore, offlineUntilPaid } from "@/lib/stores/restoreSite";
import { clearHostResolutionCache } from "@/lib/stores/hostname";
import { removeProjectDomain } from "@/lib/vercel/domains";
import {
  bringHostedWebsiteOnline,
  takeHostedWebsiteOffline,
} from "@/lib/vercel/hostedWebsites";
import type { StoreStatus } from "@/types/database";

const VALID_DISABLED_REASONS = new Set([
  "admin",
  "policy",
  "fraud",
  "owner_request",
  "unpaid",
]);

/** For the delete dialog: what deleting this site for good does to its plan. */
export async function GET(request: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single();
  if (!profile?.is_admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const storeId = request.nextUrl.searchParams.get("storeId");
  if (!storeId) return NextResponse.json({ error: "storeId is required" }, { status: 400 });
  try {
    return NextResponse.json(await previewSiteDelete(createAdminClient(), stripe, storeId));
  } catch (error) {
    if (error instanceof BillingStopError) return NextResponse.json({ error: error.message }, { status: 502 });
    throw error;
  }
}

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
      disabledReason,
      trialEndDate,
      graceEndsAt,
      mode,
      pauseReason,
      pauseNotePrivate,
      publicNoticeCopy,
      scheduledResumeAt,
      confirmSubdomain,
      hostedVercelProjectId,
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
      ? await adminClient
          .from("stores")
          .select("id, owner_id, public_status, billing_status")
          .eq("id", storeId)
          .maybeSingle()
      : null;
    if (lifecycleStore?.error) throw lifecycleStore.error;
    if (lifecycleStore && !lifecycleStore.data) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }
    const publicStatus = lifecycleStore?.data?.public_status;
    if (
      ((action === "pause" || action === "trash") && publicStatus === "trashed") ||
      (action === "restore" && publicStatus !== "trashed") ||
      (action === "resume" &&
        publicStatus !== "paused_full" &&
        publicStatus !== "paused_checkout")
    ) {
      return NextResponse.json(
        { error: "This action is unavailable for the current store status." },
        { status: 409 }
      );
    }

    const updateLifecycle = async (fields: Record<string, unknown>) => {
      let update = adminClient.from("stores").update(fields).eq("id", storeId);
      update =
        publicStatus == null
          ? update.is("public_status", null)
          : update.eq("public_status", publicStatus);
      const { data, error } = await update.select("id").maybeSingle();
      if (error) throw error;
      return data
        ? null
        : NextResponse.json(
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
        await writeAudit("publish", notes);
        clearHostResolutionCache();
        break;

      case "disable": {
        const reasonValue =
          disabledReason && VALID_DISABLED_REASONS.has(disabledReason)
            ? disabledReason
            : "admin";
        await disableStore(adminClient, storeId, user.id, notes);
        const { error: disableMetaErr } = await adminClient
          .from("stores")
          .update({
            disabled_reason: reasonValue,
            disabled_note_private: notes || null,
            disabled_at: new Date().toISOString(),
            disabled_by: user.id,
          })
          .eq("id", storeId);
        if (disableMetaErr) throw disableMetaErr;
        await writeAudit("disable", notes || reasonValue, { disabledReason: reasonValue });
        clearHostResolutionCache();
        break;
      }

      case "enable": {
        await enableStore(adminClient, storeId, user.id);
        const { error: enableMetaErr } = await adminClient
          .from("stores")
          .update({
            disabled_reason: null,
            disabled_note_private: null,
            disabled_at: null,
            disabled_by: null,
          })
          .eq("id", storeId);
        if (enableMetaErr) throw enableMetaErr;
        await writeAudit("enable", notes);
        clearHostResolutionCache();
        break;
      }

      case "suspend_unpaid": {
        const now = new Date().toISOString();
        const { error } = await adminClient
          .from("stores")
          .update({
            billing_status: "suspended",
            suspended_at: now,
            is_disabled: true,
            disabled_reason: "unpaid",
            disabled_note_private: notes || "Suspended for unpaid billing",
            disabled_at: now,
            disabled_by: user.id,
          })
          .eq("id", storeId);
        if (error) throw error;
        await writeAudit("suspend_unpaid", notes || "Unpaid billing");
        clearHostResolutionCache();
        break;
      }

      case "lift_suspension": {
        const { data: current } = await adminClient
          .from("stores")
          .select("disabled_reason")
          .eq("id", storeId)
          .single();
        const clearDisabled = !current?.disabled_reason || current.disabled_reason === "unpaid";
        const { error } = await adminClient
          .from("stores")
          .update({
            billing_status: "active",
            suspended_at: null,
            grace_ends_at: null,
            ...(clearDisabled
              ? {
                  is_disabled: false,
                  disabled_reason: null,
                  disabled_note_private: null,
                  disabled_at: null,
                  disabled_by: null,
                }
              : {}),
          })
          .eq("id", storeId);
        if (error) throw error;
        await writeAudit("lift_suspension", notes);
        clearHostResolutionCache();
        break;
      }

      case "comp_billing": {
        const compUntil = trialEndDate || "2099-12-31T23:59:59.000Z";
        const { error } = await adminClient
          .from("stores")
          .update({
            billing_status: "grace",
            suspended_at: null,
            grace_ends_at: compUntil,
            is_disabled: false,
            disabled_reason: null,
            disabled_note_private: null,
            disabled_at: null,
            disabled_by: null,
          })
          .eq("id", storeId);
        if (error) throw error;
        await writeAudit("comp_billing", notes, { compUntil });
        clearHostResolutionCache();
        break;
      }

      case "extend_grace": {
        if (!graceEndsAt) {
          return NextResponse.json(
            { error: "graceEndsAt is required for extend_grace" },
            { status: 400 }
          );
        }
        const { error } = await adminClient
          .from("stores")
          .update({ grace_ends_at: graceEndsAt })
          .eq("id", storeId);
        if (error) throw error;
        await writeAudit("extend_grace", notes, { graceEndsAt });
        break;
      }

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
        clearHostResolutionCache();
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
        clearHostResolutionCache();
        break;
      }

      case "trash": {
        // First the subscription: a closed site must never keep charging its owner.
        const addon = await stopBookingsAddon(adminClient, stripe, storeId, "trash");
        const undoAddon = async () => {
          if (addon !== "stopped") return;
          await resumeBookingsAddon(adminClient, stripe, storeId).catch(() => {}); // logged; the daily job tries again
        };
        const subscription = await stopSiteSubscription(adminClient, stripe, storeId, "trash").catch(async (error) => {
          await undoAddon();
          throw error;
        });
        const undo = async () => {
          await undoAddon();
          if (subscription === "stopped") {
            await resumeSiteSubscription(adminClient, stripe, storeId, { closeFailed: true });
          }
        };
        const now = new Date();
        const purgeAfter = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
        const conflict = await updateLifecycle({
          public_status: "trashed",
          is_disabled: true,
          trashed_at: now.toISOString(),
          trashed_by: user.id,
          purge_after: purgeAfter,
        }).catch(async (error) => {
          await undo();
          throw error;
        });

        if (conflict) {
          await undo();
          return conflict;
        }
        await writeAudit("trash", notes, { purge_after: purgeAfter, subscription });
        clearHostResolutionCache();
        break;
      }

      case "restore": {
        const resumed = await resumeSiteSubscription(adminClient, stripe, storeId);
        const undo = () =>
          stopSiteSubscription(adminClient, stripe, storeId, "trash", resumed.droppedPlanChange);
        const offline = await needsPlanAfterRestore(adminClient, lifecycleStore!.data!, resumed);
        const conflict = await updateLifecycle({
          public_status: "active",
          is_disabled: billingSuspended,
          ...(offline ? offlineUntilPaid(new Date().toISOString()) : {}),
          trashed_at: null,
          trashed_by: null,
          purge_after: null,
          pause_reason: null,
          pause_note_private: null,
          public_notice_copy: null,
          paused_at: null,
          paused_by: null,
          scheduled_resume_at: null,
        }).catch(async (error) => {
          await undo();
          throw error;
        });

        if (conflict) {
          await undo();
          return conflict;
        }
        // The website is back whatever happens here; the daily job tries the add-on again.
        await resumeBookingsAddon(adminClient, stripe, storeId).catch(() => {});
        await writeAudit("restore", notes, { offline });
        clearHostResolutionCache();
        break;
      }

      case "permanent_delete": {
        const { data: storeRow, error: storeFetchErr } = await adminClient
          .from("stores")
          .select("id, name, subdomain, owner_id, public_status")
          .eq("id", storeId)
          .single();

        if (storeFetchErr || !storeRow) {
          return NextResponse.json({ error: "Store not found" }, { status: 404 });
        }

        if (storeRow.public_status !== "trashed") {
          return NextResponse.json(
            { error: "Only closed (trashed) stores can be permanently deleted." },
            { status: 409 }
          );
        }

        if (!confirmSubdomain || confirmSubdomain !== storeRow.subdomain) {
          return NextResponse.json(
            { error: `Type "${storeRow.subdomain}" to confirm permanent deletion.` },
            { status: 400 }
          );
        }

        // Stop the renewal while we still know which subscription pays for this site.
        await stopBookingsAddon(adminClient, stripe, storeId, "delete");
        const subscription = await stopSiteSubscription(adminClient, stripe, storeId, "delete");

        // Remove custom domains from Vercel before deleting DB rows
        const { data: domainRows } = await adminClient
          .from("store_domains")
          .select("domain")
          .eq("store_id", storeId);

        const removedDomains: string[] = [];
        for (const d of (domainRows || []) as Array<{ domain: string }>) {
          try {
            await removeProjectDomain(d.domain);
            removedDomains.push(d.domain);
          } catch (vercelErr: any) {
            await writeAudit(
              "permanent_delete",
              notes,
              {
                subdomain: storeRow.subdomain,
                failedDomain: d.domain,
                removedDomains,
                error: vercelErr?.message || "Vercel domain removal failed",
              },
              "failed"
            );
            return NextResponse.json(
              {
                error: `Could not remove ${d.domain} from Vercel (${vercelErr?.message || "error"}). Deletion aborted; retry once Vercel is reachable.`,
              },
              { status: 502 }
            );
          }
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

        const { error: snapshotErr } = await adminClient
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
        if (snapshotErr) throw snapshotErr;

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
          const { error: childErr } = await adminClient.from(table).delete().eq("store_id", storeId);
          if (childErr) throw childErr;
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
        await releaseDeletedSite(adminClient, stripe, storeRow);

        if (purgeJob?.id) {
          await adminClient
            .from("site_purge_jobs")
            .update({ status: "completed", completed_at: new Date().toISOString() })
            .eq("id", purgeJob.id);
        }

        await writeAudit(
          "permanent_delete",
          notes,
          { subdomain: storeRow.subdomain, removedDomains, subscription },
          "success"
        );
        clearHostResolutionCache();
        break;
      }

      case "link_hosted_project": {
        const { error } = await adminClient
          .from("stores")
          .update({ hosted_vercel_project_id: hostedVercelProjectId || null })
          .eq("id", storeId);
        if (error) throw error;
        await writeAudit("link_hosted_project", notes, {
          hostedVercelProjectId: hostedVercelProjectId || null,
        });
        break;
      }

      case "take_website_offline": {
        const { data: storeRow } = await adminClient
          .from("stores")
          .select("hosted_vercel_project_id")
          .eq("id", storeId)
          .single();
        const projectId = hostedVercelProjectId || storeRow?.hosted_vercel_project_id;
        if (!projectId) {
          return NextResponse.json(
            { error: "No Vercel project is linked to this store." },
            { status: 400 }
          );
        }
        await takeHostedWebsiteOffline({
          adminClient,
          projectId,
          actorId: user.id,
          storeId,
          reason: notes,
        });
        break;
      }

      case "bring_website_online": {
        const { data: storeRow } = await adminClient
          .from("stores")
          .select("hosted_vercel_project_id")
          .eq("id", storeId)
          .single();
        const projectId = hostedVercelProjectId || storeRow?.hosted_vercel_project_id;
        if (!projectId) {
          return NextResponse.json(
            { error: "No Vercel project is linked to this store." },
            { status: 400 }
          );
        }
        await bringHostedWebsiteOnline({
          adminClient,
          projectId,
          actorId: user.id,
          storeId,
          reason: notes,
        });
        break;
      }

      case "extend_trial": {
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
      }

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
          clearHostResolutionCache();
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
    if (error instanceof BillingStopError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
