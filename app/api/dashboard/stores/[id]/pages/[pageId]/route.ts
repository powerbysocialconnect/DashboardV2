import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { validateOwnerParts } from "@/lib/pages/ownerPageContent";
import { normalizePageSlug, ownerPageContentPatch } from "@/lib/stores/ownerPages";
import { noteNonOwnerSave } from "@/lib/admin/editStoreServer";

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
      .select("id, owner_id, subdomain")
      .eq("id", storeId)
      .maybeSingle(),
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!store) return { error: "Store not found", status: 404 } as const;
  if (store.owner_id !== user.id && !profile?.is_admin) {
    return { error: "Forbidden", status: 403 } as const;
  }

  return { admin, store, userId: user.id } as const;
}

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const { id: storeId, pageId } = await props.params;
    const access = await assertStoreAccess(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    const { data, error } = await access.admin
      .from("store_pages")
      .select("id, title, slug, content_json, seo_title, seo_description, is_published, show_in_header, show_in_footer, updated_at")
      .eq("id", pageId)
      .eq("store_id", storeId)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: "Page not found" }, { status: 404 });
    return NextResponse.json({ page: { ...data, sections: data.content_json || [] } });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to load page" }, { status: 500 });
  }
}
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const { id: storeId, pageId } = await props.params;
    const access = await assertStoreAccess(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { admin, store } = access;
    const body = await request.json().catch(() => ({}));
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (!title) return NextResponse.json({ error: "Title cannot be empty" }, { status: 400 });
      patch.title = title.slice(0, 100);
    }

    if (typeof body.slug === "string") {
      const slugRes = normalizePageSlug(body.slug);
      if (!slugRes.ok) {
        return NextResponse.json({ error: slugRes.error }, { status: 400 });
      }
      patch.slug = slugRes.slug;
    }

    if (Array.isArray(body.sections)) {
      const checked = validateOwnerParts(body.sections);
      if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });
      patch.content_json = checked.parts;
    } else if (typeof body.content === "string" || typeof patch.title === "string") {
      // The storefront renders content_json; the owner's text lives in its first text section.
      // Unchanged text leaves it alone, so page-builder formatting survives a title or toggle edit.
      const { data: current } = await admin
        .from("store_pages")
        .select("title, content_json")
        .eq("id", pageId)
        .eq("store_id", storeId)
        .maybeSingle();
      if (!current) return NextResponse.json({ error: "Page not found" }, { status: 404 });
      const nextSections = ownerPageContentPatch(current.content_json, {
        title: String(current.title ?? ""),
        nextTitle: typeof patch.title === "string" ? patch.title : undefined,
        content: typeof body.content === "string" ? body.content : undefined,
      });
      if (nextSections) patch.content_json = nextSections;
    }

    if (typeof body.seo_title === "string") patch.seo_title = body.seo_title.trim().slice(0, 70) || null;
    if (typeof body.seo_description === "string") patch.seo_description = body.seo_description.trim().slice(0, 170) || null;

    if (typeof body.is_published === "boolean") {
      patch.is_published = body.is_published;
    }
    if (typeof body.show_in_header === "boolean") {
      patch.show_in_header = body.show_in_header;
    }
    if (typeof body.show_in_footer === "boolean") {
      patch.show_in_footer = body.show_in_footer;
    }

    const { data: updated, error } = await admin
      .from("store_pages")
      .update(patch)
      .eq("id", pageId)
      .eq("store_id", storeId)
      .select("id, title, slug, content_json, seo_title, seo_description, is_published, show_in_header, show_in_footer, updated_at")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!updated) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }

    if (store.subdomain) {
      revalidatePath(`/store/${store.subdomain}`);
      revalidatePath(`/store/${store.subdomain}/${updated.slug}`);
    }

    await noteNonOwnerSave({ userId: access.userId, store, area: "Pages", detail: `Edited "${updated.title}"`, admin });

    return NextResponse.json({ page: updated });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update page" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  props: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const { id: storeId, pageId } = await props.params;
    const access = await assertStoreAccess(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { admin, store } = access;
    const { data: deleted, error } = await admin
      .from("store_pages")
      .delete()
      .eq("id", pageId)
      .eq("store_id", storeId)
      .select("slug")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!deleted) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }

    if (store.subdomain) {
      revalidatePath(`/store/${store.subdomain}`);
    }

    await noteNonOwnerSave({ userId: access.userId, store, area: "Pages", detail: `Deleted /${deleted.slug}`, admin });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to delete page" },
      { status: 500 }
    );
  }
}
