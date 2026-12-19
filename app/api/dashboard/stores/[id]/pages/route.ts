import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { validateOwnerParts } from "@/lib/pages/ownerPageContent";
import { checkPageLimit, createOwnerPage, listOwnerPages } from "@/lib/stores/ownerPages";
import { noteNonOwnerSave } from "@/lib/admin/editStoreServer";
import { getThemeByCode } from "@/lib/themes/registry.generated";
import { themeOwnAddresses } from "@/lib/themes/ownerPageStarts";

async function assertStoreAccess(storeId: string) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return { error: "Unauthorized", status: 401 } as const;

  const admin = createAdminClient();
  const [{ data: store }, { data: profile }] = await Promise.all([
    admin
      .from("stores")
      .select("id, owner_id, subdomain, current_plan_name")
      .eq("id", storeId)
      .maybeSingle(),
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!store) return { error: "Store not found", status: 404 } as const;
  if (store.owner_id !== user.id && !profile?.is_admin) {
    return { error: "Forbidden", status: 403 } as const;
  }

  return { user, admin, store } as const;
}

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storeId } = await props.params;
    const access = await assertStoreAccess(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { admin, store } = access;
    const pages = await listOwnerPages(admin, storeId);

    const entitlements = await getStoreEntitlements(
      admin,
      storeId,
      resolveStorePlan(store).slug
    );
    const limit = checkPageLimit(entitlements.planSlug, pages.length);

    return NextResponse.json({
      pages,
      planSlug: entitlements.planSlug,
      maxPages: limit.maxPages,
      currentTotal: limit.currentTotal,
      canCreate: limit.allowed,
      limitMessage: limit.message || null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load pages" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storeId } = await props.params;
    const access = await assertStoreAccess(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { admin, store } = access;
    const body = await request.json().catch(() => ({}));

    const entitlements = await getStoreEntitlements(
      admin,
      storeId,
      resolveStorePlan(store).slug
    );

    let sections;
    if (Array.isArray(body?.sections)) {
      const checked = validateOwnerParts(body.sections);
      if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });
      sections = checked.parts;
    }

    // The store's theme uses some web addresses for its own pages; a new page there would never show.
    const { data: themeRow } = await admin
      .from("store_theme_configs")
      .select("theme_code")
      .eq("store_id", storeId)
      .maybeSingle();
    const themeDef = themeRow?.theme_code ? getThemeByCode(themeRow.theme_code) : undefined;
    const blockedSlugs = themeOwnAddresses((themeDef?.editorPages ?? []).map((p) => String(p.key)));

    const result = await createOwnerPage(admin, {
      blockedSlugs,
      storeId,
      planSlug: entitlements.planSlug,
      title: String(body?.title || ""),
      slug: String(body?.slug || ""),
      content: String(body?.content || ""),
      sections,
      showInHeader: body?.show_in_header !== false,
      showInFooter: Boolean(body?.show_in_footer),
      isPublished: body?.is_published !== false,
    });

    if (!result.ok) {
      const apiCode = result.code === "PAGE_LIMIT_REACHED" ? "plan_limit" : result.code;
      return NextResponse.json(
        {
          error: result.error,
          code: apiCode,
          limit: result.limit,
          used: result.used,
          plan: result.plan,
        },
        { status: result.status }
      );
    }

    if (store.subdomain) {
      revalidatePath(`/store/${store.subdomain}`);
      revalidatePath(`/store/${store.subdomain}/${result.page.slug}`);
    }

    await noteNonOwnerSave({
      userId: access.user.id,
      store,
      area: "Pages",
      detail: `Created "${result.page.title ?? result.page.slug}"`,
      admin,
    });

    return NextResponse.json({ page: result.page }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to create page" },
      { status: 500 }
    );
  }
}
