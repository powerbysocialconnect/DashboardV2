import type { NextRequest } from "next/server";
import { loadPolicy, loadStoreReturnDays } from "@/lib/issues/data";
import { issueFailure } from "@/lib/issues/http";
import { STORE_RETURN_DAYS } from "@/lib/issues/rules";
import { sellerAccess } from "@/lib/issues/sellerAccess";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { isStallStore } from "@/lib/stalls/plans";

type Props = { params: Promise<{ id: string }> };

async function storeOwner(id: string) {
  const access = await sellerAccess(id);
  if ("error" in access) return access;
  if (access.role !== "seller") return { error: refuse("Only the owner can change this.", 403) };
  if (isStallStore(access.store)) return { error: refuse("Stalls all use the same return time.", 400) };
  return access;
}

const choices = (least: number) => STORE_RETURN_DAYS.filter((days) => days >= least);

export async function GET(_request: NextRequest, { params }: Props) {
  try {
    const access = await storeOwner((await params).id);
    if ("error" in access) return access.error;
    const policy = await loadPolicy(access.admin);
    return reply({
      returnDays: await loadStoreReturnDays(access.admin, access.store.id, policy),
      choices: choices(policy.store_return_days),
      problemDays: policy.problem_window_days,
    });
  } catch (err) {
    return issueFailure(err);
  }
}

/** How long the Store takes back things a buyer no longer wants. Problems with an order are not up to the Store. */
export async function PATCH(request: NextRequest, { params }: Props) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your dashboard.", 403);
    const access = await storeOwner((await params).id);
    if ("error" in access) return access.error;
    const { returnDays } = await readBody(request);
    const allowed = choices((await loadPolicy(access.admin)).store_return_days);
    if (typeof returnDays !== "number" || !allowed.includes(returnDays)) {
      return refuse(`Choose one of these: ${allowed.join(", ")} days.`);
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
