/**
 * Closing or deleting a website or store must also stop its Stripe subscription, so the owner is
 * not charged for something that is gone. Both apps have a copy of this file (admin and owners can
 * delete from either one): keep the two the same.
 *
 * - Moved to Trash: the subscription does not renew. A restore turns the renewal back on.
 * - Deleted for good: the same, without a way back. The owner gets no refund, so the plan runs to
 *   the end of the time they paid for. The subscription then names the deleted site, so that no
 *   other site can use it up.
 * - Not paid for (a failed payment): the subscription ends now.
 * - A subscription that also pays for another open site is left running.
 *
 * Every function throws BillingStopError when Stripe or the database does not answer. Callers must
 * then stop: better a site that is still there than a hidden one that keeps charging.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

type Db = Pick<SupabaseClient, "from" | "rpc">;

type Subscription = {
  id: string;
  status: string;
  created: number;
  cancel_at_period_end: boolean;
  schedule?: string | { id: string } | null;
  metadata?: Record<string, string> | null;
  cancel_at?: number | null;
  /** Older Stripe versions have the date here, newer ones on the items. */
  current_period_end?: number;
  items?: { data: { id: string; current_period_end?: number }[] };
};

/** The few Stripe calls used here; the two apps have different versions of the Stripe package. */
export type StripeForClosing = {
  subscriptions: {
    retrieve(id: string): Promise<Subscription>;
    update(
      id: string,
      params: { cancel_at_period_end?: boolean; metadata?: Record<string, string> }
    ): Promise<Subscription>;
    cancel(id: string): Promise<Subscription>;
    list(params: { customer: string; limit: number; starting_after?: string }): PromiseLike<{
      data: Subscription[];
      has_more: boolean;
    }>;
  };
  subscriptionSchedules: { release(id: string): Promise<unknown> };
};

/** Says that our close stopped the renewal, not the owner, so a restore may turn it back on. */
const CLOSED_MARK = "closedSite";
const DROPPED_CHANGE_MARK = "droppedPlanChange";

const ENDED = new Set(["canceled", "incomplete_expired"]);
const PAID = new Set(["active", "trialing"]);

export class BillingStopError extends Error {
  constructor(cause: unknown) {
    super("We could not reach the billing service, so nothing was changed. Please try again in a moment.", { cause });
    this.name = "BillingStopError";
  }
}

async function orStop<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof BillingStopError) throw error;
    console.error("[close-billing]", error);
    throw new BillingStopError(error);
  }
}

/** The subscription, or null when Stripe does not know it any more. */
async function readSubscription(stripe: StripeForClosing, id: string): Promise<Subscription | null> {
  try {
    return await stripe.subscriptions.retrieve(id);
  } catch (error) {
    const { code, message } = error as { code?: string; message?: string };
    // "a similar object exists in live mode" means a wrong key, not a subscription that is gone.
    if (code === "resource_missing" && !/similar object exists/i.test(message ?? "")) return null;
    throw error;
  }
}

type Site = { id: string; owner_id: string | null; trashed_at: string | null; public_status: string | null };

async function rows<T>(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw error;
  return data as T;
}

/** Which subscription pays for this site, and whether other sites use the same one. */
async function payingSubscription(
  db: Db,
  siteId: string
): Promise<{ id: string; otherOpen: boolean; otherTrashed: boolean; after: number | null } | null> {
  const site = await rows<Site | null>(
    db.from("stores").select("id, owner_id, trashed_at, public_status").eq("id", siteId).maybeSingle()
  );
  if (!site) return null;

  const own = await rows<{ stripe_subscription_id: string | null } | null>(
    db.from("store_billing_settings").select("stripe_subscription_id").eq("store_id", siteId).maybeSingle()
  );
  const holders = async (subscriptionId: string) => {
    const named = await rows<{ store_id: string }[] | null>(
      db.from("store_billing_settings").select("store_id").eq("stripe_subscription_id", subscriptionId)
    );
    return (named ?? []).map((row) => row.store_id);
  };

  if (own?.stripe_subscription_id) {
    const others = (await holders(own.stripe_subscription_id)).filter((id) => id !== siteId);
    const sites = others.length
      ? await rows<Pick<Site, "id" | "public_status">[] | null>(db.from("stores").select("id, public_status").in("id", others))
      : [];
    const open = (sites ?? []).some((s) => s.public_status !== "trashed");
    return { id: own.stripe_subscription_id, otherOpen: open, otherTrashed: others.length > 0 && !open, after: null };
  }

  // An older plan is only on the owner's account. Once a site names it, it is not this site's.
  if (!site.owner_id) return null;
  const account = await rows<{ stripe_subscription_id: string | null; subscription_plan: string | null } | null>(
    db.from("profiles").select("stripe_subscription_id, subscription_plan").eq("id", site.owner_id).maybeSingle()
  );
  const accountSub = account?.stripe_subscription_id;
  if (!accountSub || (await holders(accountSub)).length) return null;
  const covered =
    (await rows<string[] | null>(
      db.rpc("account_subscription_site_ids", {
        p_user_id: site.owner_id,
        p_subscription_id: accountSub,
        p_plan: account.subscription_plan,
      })
    )) ?? [];
  if (covered.includes(siteId)) {
    return { id: accountSub, otherOpen: covered.length > 1, otherTrashed: false, after: null };
  }
  // Open sites use it, or (nothing covered) it paid for sites that are all in the Trash now. A plan
  // bought after this site went to the Trash is for a new site.
  if (covered.length || site.public_status !== "trashed") return null;
  const trashed = await rows<{ id: string }[] | null>(
    db.from("stores").select("id").eq("owner_id", site.owner_id).eq("public_status", "trashed").neq("id", siteId)
  );
  return {
    id: accountSub,
    otherOpen: false,
    otherTrashed: (trashed ?? []).length > 0,
    after: site.trashed_at ? Date.parse(site.trashed_at) : null,
  };
}

/** "none": nothing to stop. "kept": another open site uses it. "stopped": no renewal. "ended": over now. */
export type CloseResult = "none" | "kept" | "stopped" | "ended";

type Decision =
  | { result: "none" | "kept" }
  | { result: "stopped" | "ended"; sub: Subscription; sharedWithTrashed: boolean };

/** What closing this site does to its subscription. Changes nothing. */
async function decideClose(db: Db, stripe: StripeForClosing, siteId: string): Promise<Decision> {
  const paying = await payingSubscription(db, siteId);
  if (!paying) return { result: "none" };
  if (paying.otherOpen) return { result: "kept" };
  const sub = await readSubscription(stripe, paying.id);
  if (!sub || ENDED.has(sub.status)) return { result: "none" };
  if (paying.after !== null && sub.created * 1000 > paying.after) return { result: "none" };
  // Not paid for: there is no paid time to keep.
  return { result: PAID.has(sub.status) ? "stopped" : "ended", sub, sharedWithTrashed: paying.otherTrashed };
}

function paidUntil(sub: Subscription): string | null {
  const ends = (sub.items?.data ?? []).map((item) => item.current_period_end).filter((end): end is number => Boolean(end));
  const end = sub.cancel_at ?? (ends.length ? Math.min(...ends) : sub.current_period_end);
  return end ? new Date(end * 1000).toISOString() : null;
}

/** For the delete dialog: what deleting this site for good does to its plan, and until when that plan runs. */
export function previewSiteDelete(
  db: Db,
  stripe: StripeForClosing,
  siteId: string
): Promise<{ result: CloseResult; endsAt: string | null }> {
  return orStop(async () => {
    const decision = await decideClose(db, stripe, siteId);
    return { result: decision.result, endsAt: "sub" in decision && decision.result === "stopped" ? paidUntil(decision.sub) : null };
  });
}

/** Call before the site is moved to the Trash ("trash") or deleted for good ("delete"). */
export function stopSiteSubscription(
  db: Db,
  stripe: StripeForClosing,
  siteId: string,
  mode: "trash" | "delete",
  /** A restore that failed dropped the note about a booked plan change: write it again. */
  droppedPlanChange = false
): Promise<CloseResult> {
  return orStop(async () => {
    const decision = await decideClose(db, stripe, siteId);
    if (!("sub" in decision)) return decision.result;
    const { sub, sharedWithTrashed } = decision;

    // The webhook must not move what is left of a deleted site's plan to another site of the owner,
    // so name the site on it. Not when a site in the Trash shares the plan: that one can come back.
    const name: Record<string, string> =
      mode === "delete" && !sharedWithTrashed && !sub.metadata?.storeId ? { storeId: siteId } : {};
    if (decision.result === "ended") {
      if (name.storeId) await stripe.subscriptions.update(sub.id, { metadata: name });
      await stripe.subscriptions.cancel(sub.id);
      return "ended";
    }
    if (sub.cancel_at_period_end) {
      // Usual for a delete: the site comes from the Trash, where the renewal stopped already.
      if (name.storeId) await stripe.subscriptions.update(sub.id, { metadata: name });
      return "stopped";
    }
    const schedule = typeof sub.schedule === "string" ? sub.schedule : sub.schedule?.id;
    if (schedule) {
      // Noted first: if a later step fails, the next try finds no schedule but still knows of it.
      await stripe.subscriptions.update(sub.id, { metadata: { [DROPPED_CHANGE_MARK]: "yes" } });
      await stripe.subscriptionSchedules.release(schedule);
    }
    await stripe.subscriptions.update(sub.id, {
      cancel_at_period_end: true,
      metadata: { [CLOSED_MARK]: siteId, ...name, ...(droppedPlanChange ? { [DROPPED_CHANGE_MARK]: "yes" } : {}) },
    });
    return "stopped";
  });
}

/**
 * Call after a site was deleted for good. Its plan still runs to the end of the paid time, and an
 * owner's account can hold a copy of it: without this, the owner's other sites would use that plan
 * and a new site could not get its own. Never throws: the site is gone, and the nightly billing
 * check does the same for a subscription that names a deleted site.
 */
export async function releaseDeletedSite(
  db: Db,
  stripe: StripeForClosing,
  site: { id: string; owner_id: string | null }
): Promise<void> {
  if (!site.owner_id) return;
  try {
    const account = await rows<{ stripe_subscription_id: string | null } | null>(
      db.from("profiles").select("stripe_subscription_id").eq("id", site.owner_id).maybeSingle()
    );
    if (!account?.stripe_subscription_id) return;
    const checkedAt = new Date().toISOString();
    const sub = await readSubscription(stripe, account.stripe_subscription_id);
    if (sub?.metadata?.storeId !== site.id) return;
    await rows(
      db.rpc("sync_site_stripe_billing", {
        p_subscription_id: sub.id,
        p_checked_at: checkedAt,
        p_status: sub.status,
        p_period_end: paidUntil(sub),
        p_store_id: site.id,
      })
    );
  } catch (error) {
    console.error("[close-billing] the account still holds the plan of deleted site", site.id, error);
  }
}

export type ResumeResult = {
  /** "running": paid and renewing (or cancelled by the owner, and left so). "ended": no paid plan any more. */
  state: "none" | "running" | "ended";
  /** A plan change was booked before the close and has to be booked again. */
  droppedPlanChange: boolean;
};

/**
 * Call before a site comes back from the Trash. Only undoes what stopSiteSubscription did.
 * `closeFailed`: the site could not be moved to the Trash. The dropped plan change stays noted, so
 * the owner still hears of it after the next close and restore.
 */
export function resumeSiteSubscription(
  db: Db,
  stripe: StripeForClosing,
  siteId: string,
  { closeFailed = false } = {}
): Promise<ResumeResult> {
  return orStop(async () => {
    const paying = await payingSubscription(db, siteId);
    if (!paying) return { state: "none", droppedPlanChange: false };
    const sub = await readSubscription(stripe, paying.id);
    if (sub && paying.after !== null && sub.created * 1000 > paying.after) return { state: "none", droppedPlanChange: false };
    if (!sub || ENDED.has(sub.status)) return { state: "ended", droppedPlanChange: false };
    if (!sub.metadata?.[CLOSED_MARK]) return { state: "running", droppedPlanChange: false };
    await stripe.subscriptions.update(sub.id, {
      cancel_at_period_end: false,
      metadata: { [CLOSED_MARK]: "", ...(closeFailed ? {} : { [DROPPED_CHANGE_MARK]: "" }) },
    });
    return { state: "running", droppedPlanChange: Boolean(sub.metadata[DROPPED_CHANGE_MARK]) };
  });
}

/** Call before an account is deleted: ends every subscription the person pays. Safe to repeat. */
export function endAccountSubscriptions(db: Db, stripe: StripeForClosing, userId: string): Promise<number> {
  return orStop(async () => {
    const account = await rows<{ stripe_subscription_id: string | null; stripe_customer_id: string | null } | null>(
      db.from("profiles").select("stripe_subscription_id, stripe_customer_id").eq("id", userId).maybeSingle()
    );
    const sites = (await rows<{ id: string }[] | null>(db.from("stores").select("id").eq("owner_id", userId))) ?? [];
    const named = sites.length
      ? (await rows<{ stripe_subscription_id: string | null }[] | null>(
          db.from("store_billing_settings").select("stripe_subscription_id").in("store_id", sites.map((s) => s.id))
        )) ?? []
      : [];
    const ids = new Set([account?.stripe_subscription_id, ...named.map((row) => row.stripe_subscription_id)].filter(Boolean) as string[]);

    // Also the ones we hold no record of: after this nobody can sign in to cancel them.
    if (account?.stripe_customer_id) {
      let after: string | undefined;
      do {
        const page = await stripe.subscriptions
          .list({ customer: account.stripe_customer_id, limit: 100, ...(after ? { starting_after: after } : {}) })
          .then((result) => result, (error) => {
            if ((error as { code?: string }).code !== "resource_missing" || /similar object exists/i.test((error as Error).message)) throw error;
            return { data: [] as Subscription[], has_more: false };
          });
        page.data.forEach((sub) => ids.add(sub.id));
        after = page.has_more ? page.data.at(-1)?.id : undefined;
      } while (after);
    }

    let ended = 0;
    for (const id of ids) {
      const sub = await readSubscription(stripe, id);
      if (!sub || ENDED.has(sub.status)) continue;
      await stripe.subscriptions.cancel(id);
      ended += 1;
    }
    return ended;
  });
}
