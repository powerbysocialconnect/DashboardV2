import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { sanitizeSvgMarkup } from "@/lib/stalls/social";

/** "{handle}" on its own (a website), or an http(s) link that contains {handle}. */
function isLinkPattern(value: string): boolean {
  if (value === "{handle}") return true;
  if (!value.includes("{handle}")) return false;
  try {
    const url = new URL(value.replace("{handle}", "name"));
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

const PATTERN_HELP = "Use a full link with {handle} in it, such as https://www.tiktok.com/@{handle}.";

function saveFailed(error: { code?: string }) {
  if (error.code === "23505") {
    return NextResponse.json({ error: "A network with that short name already exists." }, { status: 409 });
  }
  console.error("[stall social networks]", error.code);
  return NextResponse.json({ error: "We could not save that. Please try again." }, { status: 500 });
}

/**
 * GET /api/admin/stalls/social-networks
 * Lists all stall social networks for Admin > Stalls > Social networks.
 */
export async function GET() {
  try {
    await requireAdminUser();
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("stall_social_networks")
      .select("id, slug, name, svg_markup, url_pattern, enabled, sort_order, created_at, updated_at")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (error) {
      return saveFailed(error);
    }
    return NextResponse.json({ networks: data ?? [] });
  } catch (err) {
    return domainErrorResponse(err);
  }
}

/**
 * POST /api/admin/stalls/social-networks
 * Adds a new social network to the admin-managed Stall list.
 */
export async function POST(request: NextRequest) {
  try {
    await requireAdminUser();
    const body = await request.json().catch(() => ({}));
    const name = String(body?.name || "").trim();
    const rawSlug = String(body?.slug || name)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const urlPattern = String(body?.url_pattern || "").trim();
    const svgMarkup = sanitizeSvgMarkup(String(body?.svg_markup || ""));
    const enabled = body?.enabled !== false;
    const sortOrder = Number.isFinite(Number(body?.sort_order)) ? Number(body.sort_order) : 50;

    if (!name || !rawSlug) {
      return NextResponse.json({ error: "Name and slug are required." }, { status: 400 });
    }
    if (!isLinkPattern(urlPattern)) {
      return NextResponse.json({ error: PATTERN_HELP }, { status: 400 });
    }
    if (!svgMarkup) {
      return NextResponse.json({ error: "Provide a valid <svg> icon." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("stall_social_networks")
      .insert({
        slug: rawSlug,
        name,
        svg_markup: svgMarkup,
        url_pattern: urlPattern,
        enabled,
        sort_order: sortOrder,
      })
      .select("*")
      .single();

    if (error) {
      return saveFailed(error);
    }
    return NextResponse.json({ network: data }, { status: 201 });
  } catch (err) {
    return domainErrorResponse(err);
  }
}

/**
 * PATCH /api/admin/stalls/social-networks
 * Updates an existing social network (name, SVG, url_pattern, enabled, sort_order).
 */
export async function PATCH(request: NextRequest) {
  try {
    await requireAdminUser();
    const body = await request.json().catch(() => ({}));
    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Network id is required." }, { status: 400 });
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
    if (typeof body.url_pattern === "string" && body.url_pattern.trim()) {
      if (!isLinkPattern(body.url_pattern.trim())) {
        return NextResponse.json({ error: PATTERN_HELP }, { status: 400 });
      }
      patch.url_pattern = body.url_pattern.trim();
    }
    if (typeof body.svg_markup === "string") {
      const clean = sanitizeSvgMarkup(body.svg_markup);
      if (!clean) {
        return NextResponse.json({ error: "Provide a valid <svg> icon." }, { status: 400 });
      }
      patch.svg_markup = clean;
    }
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
    if (typeof body.sort_order === "number" && Number.isFinite(body.sort_order)) {
      patch.sort_order = body.sort_order;
    }

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("stall_social_networks")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return saveFailed(error);
    }
    return NextResponse.json({ network: data });
  } catch (err) {
    return domainErrorResponse(err);
  }
}

/**
 * DELETE /api/admin/stalls/social-networks?id=...
 */
export async function DELETE(request: NextRequest) {
  try {
    await requireAdminUser();
    const id = request.nextUrl.searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json({ error: "Network id is required." }, { status: 400 });
    }
    const admin = createAdminClient();
    const { error } = await admin.from("stall_social_networks").delete().eq("id", id);
    if (error) {
      return saveFailed(error);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
