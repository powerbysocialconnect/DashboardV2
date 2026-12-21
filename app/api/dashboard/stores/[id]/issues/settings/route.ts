import type { NextRequest } from "next/server";
import { loadPolicy, loadReturnDaysToday, type SellerKind } from "@/lib/issues/data";
import { issueFailure } from "@/lib/issues/http";
import { STORE_RETURN_DAYS, type IssuePolicy } from "@/lib/issues/rules";
import { sellerAccess } from "@/lib/issues/sellerAccess";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { isStallStore } from "@/lib/stalls/plans";

type Props = { params: Promise<{ id: string }> };

async function ownerOf(id: string) {
  const access = await sellerAccess(id);
  if ("error" in access) return access;
  if (access.role !== "seller") return { error: refuse("Only the owner can change this.", 403) };
  let kind: SellerKind = "store";
  if (isStallStore(access.store)) {
    const { data, error } = await access.admin.from("stores").select("seller_type").eq("id", access.store.id).single();
    if (error) throw error;
    kind = data.seller_type === "trader" ? "trader" : "private";
  }
  return { ...access, kind };
}

/** What this seller can pick. 0 = no returns for a change of mind. One choice means it is fixed. */
function choicesFor(kind: SellerKind, policy: IssuePolicy) {
  if (kind === "trader") return [policy.trader_return_days];
  if (kind === "private") return [0, STORE_RETURN_DAYS[0]];
  return STORE_RETURN_DAYS.filter((days) => days >= policy.store_return_days);
}

export async function GET(_request: NextRequest, { params }: Props) {
  try {
    const access = await ownerOf((await params).id);
    if ("error" in access) return access.error;
    const policy = await loadPolicy(access.admin);
    return reply({
      returnDays: await loadReturnDaysToday(access.admin, access.store.id, access.kind, policy),
      choices: choicesFor(access.kind, policy),
      problemDays: policy.problem_window_days,
    });
  } catch (err) {
    return issueFailure(err);
  }
}

/**
 * How long the seller takes back things a buyer no longer wants, for orders made from now on. Problems with an order
 * are not up to the seller.
 */
export async function PATCH(request: NextRequest, { params }: Props) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your dashboard.", 403);
    const access = await ownerOf((await params).id);
    if ("error" in access) return access.error;
    if (access.kind === "trader") return refuse("Business sellers always take returns, so this cannot be changed.");
    const { returnDays } = await readBody(request);
    const allowed = choicesFor(access.kind, await loadPolicy(access.admin));
    if (typeof returnDays !== "number" || !allowed.includes(returnDays)) {
      return refuse(`Choose one of these: ${allowed.join(", ")} days.`);
    }
    if (returnDays === 0) {
      const off = await access.admin.from("store_issue_settings").delete().eq("store_id", access.store.id);
      if (off.error) throw off.error;
      return reply({ ok: true, returnDays });
    }
    const { error } = await access.admin.from("store_issue_settings").upsert(
      {
        store_id: access.store.id,
        return_days: returnDays,
        updated_at: new Date().toISOString(),
        updated_by: access.user.id,
      },
      { onConflict: "store_id" }
    );
    if (error) throw error;
    return reply({ ok: true, returnDays });
  } catch (err) {
    return issueFailure(err);
  }
}
