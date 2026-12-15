/**
 * Dashboard reads and writes for portfolio projects. The caller must already have checked store
 * access; every query here is still scoped by store_id.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROJECT_LIMITS, slugify, storePhotoPrefix, validateProject, type ProjectRow } from "./model";

const COLUMNS =
  "id, store_id, title, slug, category, subtitle, cover_url, body_html, gallery, sort_order, is_visible";

export type ServiceResult<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

const fail = (status: number, error: string) => ({ ok: false as const, status, error });
const SLUG_TAKEN = "Another project already uses this web address.";

function dbFail(error: { code?: string; message?: string }) {
  if (error.code === "23505") return fail(409, SLUG_TAKEN);
  // Table not created yet (migration not applied).
  if (error.code === "42P01" || error.code === "PGRST205") {
    return fail(503, "Projects are not switched on yet. Please try again later.");
  }
  console.error("[portfolio projects]", error.message);
  return fail(500, "Something went wrong with your projects. Please try again.");
}

export async function listProjects(admin: SupabaseClient, storeId: string): Promise<ServiceResult<ProjectRow[]>> {
  const { data, error } = await admin
    .from("store_projects")
    .select(COLUMNS)
    .eq("store_id", storeId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return dbFail(error);
  return { ok: true, value: (data || []) as ProjectRow[] };
}

export async function createProject(
  admin: SupabaseClient,
  storeId: string,
  body: unknown,
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
): Promise<ServiceResult<ProjectRow>> {
  const parsed = validateProject(body, storePhotoPrefix(supabaseUrl, storeId));
  if (!parsed.ok) return fail(400, parsed.error);
  const existing = await listProjects(admin, storeId);
  if (!existing.ok) return existing;
  if (existing.value.length >= PROJECT_LIMITS.perStore) {
    return fail(400, `You can add up to ${PROJECT_LIMITS.perStore} projects.`);
  }

  const input = parsed.value;
  const taken = new Set(existing.value.map((p) => p.slug));
  if (taken.has(input.slug)) {
    // A typed address is the owner's choice; an automatic one gets a number.
    const typed = (body as { slug?: unknown }).slug;
    if (typeof typed === "string" && typed.trim()) return fail(409, SLUG_TAKEN);
    const base = slugify(input.slug.slice(0, PROJECT_LIMITS.slug - 4));
    let n = 2;
    while (taken.has(`${base}-${n}`)) n++;
    input.slug = `${base}-${n}`;
  }
  const sortOrder = existing.value.reduce((max, p) => Math.max(max, p.sort_order), -1) + 1;

  const { data, error } = await admin
    .from("store_projects")
    .insert({ ...input, store_id: storeId, sort_order: sortOrder })
    .select(COLUMNS)
    .single();
  if (error) return dbFail(error);
  return { ok: true, value: data as ProjectRow };
}

/** Partial edit: the sent fields are merged over the saved row, then the whole project is checked. */
export async function updateProject(
  admin: SupabaseClient,
  storeId: string,
  projectId: string,
  body: unknown,
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
): Promise<ServiceResult<ProjectRow>> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Send the project details.");
  const { data: current, error: readError } = await admin
    .from("store_projects")
    .select(COLUMNS)
    .eq("id", projectId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (readError) return dbFail(readError);
  if (!current) return fail(404, "Project not found.");

  const merged = { ...(current as ProjectRow), ...(body as object) };
  // An emptied web address keeps the old one, so shared links don't change by accident.
  if (!String(merged.slug ?? "").trim()) merged.slug = (current as ProjectRow).slug;
  const parsed = validateProject(merged, storePhotoPrefix(supabaseUrl, storeId));
  if (!parsed.ok) return fail(400, parsed.error);

  const { data, error } = await admin
    .from("store_projects")
    .update(parsed.value)
    .eq("id", projectId)
    .eq("store_id", storeId)
    .select(COLUMNS)
    .single();
  if (error) return dbFail(error);
  return { ok: true, value: data as ProjectRow };
}

export async function deleteProject(
  admin: SupabaseClient,
  storeId: string,
  projectId: string
): Promise<ServiceResult<true>> {
  const { data, error } = await admin
    .from("store_projects")
    .delete()
    .eq("id", projectId)
    .eq("store_id", storeId)
    .select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail(404, "Project not found.");
  return { ok: true, value: true };
}

/** `ids` must be exactly this store's projects, in the new order. */
export async function reorderProjects(
  admin: SupabaseClient,
  storeId: string,
  ids: unknown
): Promise<ServiceResult<true>> {
  const existing = await listProjects(admin, storeId);
  if (!existing.ok) return existing;
  const known = new Set(existing.value.map((p) => p.id));
  const valid =
    Array.isArray(ids) &&
    ids.length === known.size &&
    new Set(ids).size === ids.length &&
    ids.every((id) => typeof id === "string" && known.has(id));
  if (!valid) return fail(400, "The project list changed. Reload the page and try again.");

  for (const [index, id] of (ids as string[]).entries()) {
    const { error } = await admin
      .from("store_projects")
      .update({ sort_order: index })
      .eq("id", id)
      .eq("store_id", storeId);
    if (error) return dbFail(error);
  }
  return { ok: true, value: true };
}
