import type { NextRequest } from "next/server";
import { loadPolicy, loadStoreDays } from "@/lib/issues/data";
import { issueFailure } from "@/lib/issues/http";
import { sellerAccess } from "@/lib/issues/sellerAccess";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { isStallStore } from "@/lib/stalls/plans";

type Props = { params: Promise<{ id: string }> };
const MAX_DAYS = 90;

async function storeOwner(id: string) {
  const access = await sellerAccess(id);
  if ("error" in access) return access;
  if (access.role !== "seller") return { error: refuse("Only the owner can change this.", 403) };
  if (isStallStore(access.store)) return { error: refuse("Every stall uses the same refund time.", 400) };
  return access;
}

export async function GET(_request: NextRequest, { params }: Props) {
  try {
    const access = await storeOwner((await params).id);
    if ("error" in access) return access.error;
    const [{ store_window_days: min }, days] = await Promise.all([
      loadPolicy(access.admin),
      loadStoreDays(access.admin, access.store.id),
    ]);
    return reply({ windowDays: Math.max(min, days ?? 0), minDays: min, maxDays: MAX_DAYS });
  } catch (err) {
    return issueFailure(err);
  }
}

/** A Store can give its buyers longer than the platform minimum, never less. */
export async function PATCH(request: NextRequest, { params }: Props) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your dashboard.", 403);
    const access = await storeOwner((await params).id);
    if ("error" in access) return access.error;
    const { windowDays } = await readBody(request);
    const { store_window_days: min } = await loadPolicy(access.admin);
    if (typeof windowDays !== "number" || !Number.isInteger(windowDays) || windowDays < min || windowDays > MAX_DAYS) {
      return refuse(`Choose between ${min} and ${MAX_DAYS} days.`);
    }
    const { error } = await access.admin.from("store_issue_settings").upsert(
      {
        store_id: access.store.id,
        window_days: windowDays,
        updated_at: new Date().toISOString(),
        updated_by: access.user.id,
      },
      { onConflict: "store_id" }
    );
    if (error) throw error;
    return reply({ ok: true, windowDays });
  } catch (err) {
    return issueFailure(err);
  }
}
