import type { SupabaseClient } from "@supabase/supabase-js";
import { logStoreAction } from "../logStoreAction";
import { plainTextToTiptapDoc } from "../../pages/richText";

const RESERVED_SLUGS = new Set([
  "cart",
  "checkout",
  "products",
  "product",
  "collections",
  "collection",
  "login",
  "api",
  "account",
  "orders",
  "search",
  "admin",
  "dashboard",
  "pages",
  "success",
]);

function normalizeAndValidateSlug(rawSlug: string): string {
  const cleanSlug = rawSlug.trim().toLowerCase().replace(/^\/+/, "");
  if (!cleanSlug || !/^[a-z0-9-]+$/.test(cleanSlug)) {
    throw new Error(`Invalid page slug "${rawSlug}": only lowercase letters, numbers, and hyphens ([a-z0-9-]) are allowed.`);
  }
  if (RESERVED_SLUGS.has(cleanSlug)) {
    throw new Error(`Slug "${cleanSlug}" is reserved and cannot be used for a custom page.`);
  }
  return cleanSlug;
}

export async function listStorePages(admin: SupabaseClient, storeId: string) {
  const { data, error } = await admin
    .from("store_pages")
    .select("id, title, slug, is_published, show_in_header, show_in_footer, updated_at")
    .eq("store_id", storeId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function addStorePage(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    title: string;
    slug: string;
    content: string;
    showInHeader?: boolean;
    showInFooter?: boolean;
    isPublished?: boolean;
    dryRun: boolean;
    actorId: string;
    actorLabel: string;
  }
) {
  const {
    storeId,
    title,
    slug,
    content,
    showInHeader = false,
    showInFooter = false,
    isPublished = true,
    dryRun,
    actorId,
    actorLabel,
  } = opts;

  const cleanSlug = normalizeAndValidateSlug(slug);
  const { data: existing } = await admin
    .from("store_pages")
    .select("id, slug")
    .eq("store_id", storeId)
    .eq("slug", cleanSlug)
    .maybeSingle();

  if (existing) {
    throw new Error(`Page with slug "${cleanSlug}" already exists. Use pages:update instead.`);
  }

  const payload = {
    store_id: storeId,
    title: title.trim(),
    slug: cleanSlug,
    is_published: isPublished,
    show_in_header: showInHeader,
    show_in_footer: showInFooter,
    content_json: [
      {
        id: `sec-${Date.now()}`,
        type: "text",
        heading: title.trim(),
        content: content.trim(),
        content_doc: plainTextToTiptapDoc(content.trim()),
      },
    ],
  };

  if (!dryRun) {
    const { data: created, error } = await admin
      .from("store_pages")
      .insert(payload)
      .select("id, title, slug, is_published")
      .single();
    if (error) throw error;

    await logStoreAction(admin, {
      store_id: storeId,
      action: "cli_page_added",
      details: { actor: actorLabel, before: null, after: created },
      performed_by: actorId,
    });
  }

  return { before: null, after: payload };
}

export async function updateStorePage(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    slug: string;
    title?: string;
    content?: string;
    isPublished?: boolean;
    dryRun: boolean;
    actorId: string;
    actorLabel: string;
  }
) {
  const { storeId, slug, title, content, isPublished, dryRun, actorId, actorLabel } = opts;
  const cleanSlug = normalizeAndValidateSlug(slug);

  const { data: existing, error: fetchErr } = await admin
    .from("store_pages")
    .select("*")
    .eq("store_id", storeId)
    .eq("slug", cleanSlug)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) throw new Error(`Page "${cleanSlug}" not found.`);

  const nextContentJson =
    content !== undefined
      ? [
          {
            id: existing.content_json?.[0]?.id || `sec-${Date.now()}`,
            type: "text",
            heading: title?.trim() || existing.title,
            content: content.trim(),
            content_doc: plainTextToTiptapDoc(content.trim()),
          },
        ]
      : existing.content_json;

  const patch = {
    ...(title !== undefined ? { title: title.trim() } : {}),
    ...(isPublished !== undefined ? { is_published: isPublished } : {}),
    content_json: nextContentJson,
    updated_at: new Date().toISOString(),
  };

  if (!dryRun) {
    const { error } = await admin
      .from("store_pages")
      .update(patch)
      .eq("id", existing.id);
    if (error) throw error;

    await logStoreAction(admin, {
      store_id: storeId,
      action: "cli_page_updated",
      details: { actor: actorLabel, slug: cleanSlug, before: existing, after: patch },
      performed_by: actorId,
    });
  }

  return { before: existing, after: { ...existing, ...patch } };
}
