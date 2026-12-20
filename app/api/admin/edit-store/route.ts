import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { ADMIN_EDIT_COOKIE } from "@/lib/admin/editStore";
import { adminEditCookieOptions } from "@/lib/admin/editStoreServer";
import { exitAdminEdit, startAdminEdit, type RouteOutcome } from "@/lib/admin/editStoreRoutes";

async function currentUserId(): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function respond(outcome: RouteOutcome) {
  const jar = await cookies();
  if (outcome.setCookie) jar.set(ADMIN_EDIT_COOKIE, outcome.setCookie, adminEditCookieOptions());
  if (outcome.clearCookie) jar.delete(ADMIN_EDIT_COOKIE);
  return NextResponse.json(outcome.body, { status: outcome.status });
}

/** Start editing a client's store or stall as admin. Body: { storeId, founderOverride?, reason? }. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const outcome = await startAdminEdit({
    userId: await currentUserId(),
    storeId: body?.storeId,
    founderOverride: body?.founderOverride === true,
    overrideReason: body?.reason,
    admin: createAdminClient(),
  });
  return respond(outcome);
}

/** Leave admin editing. Always clears the cookie. */
export async function DELETE() {
  const jar = await cookies();
  const outcome = await exitAdminEdit({
    userId: await currentUserId(),
    cookieValue: jar.get(ADMIN_EDIT_COOKIE)?.value,
    admin: createAdminClient(),
  });
  return respond(outcome);
}
