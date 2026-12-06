import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import {
  HeadlessLinkError,
  checkHeadlessReachability,
  handlePutHeadlessLink,
  normalizeHeadlessUrl,
} from "@/lib/admin/headlessLink";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await context.params;
  const body = await request.json().catch(() => ({}));
  const adminClient = createAdminClient();
  const dashboardHost = request.headers.get("host") || undefined;

  const result = await handlePutHeadlessLink(
    {
      storeId,
      url: typeof body?.url === "string" ? body.url : null,
      projectId: typeof body?.projectId === "string" ? body.projectId : null,
      unlink: body?.unlink === true,
    },
    {
      dashboardHost,
      requireAdmin: async () => {
        const { user } = await requireAdminUser();
        return { userId: user.id };
      },
      getStore: async (id) => {
        const { data } = await adminClient
          .from("stores")
          .select("id")
          .eq("id", id)
          .maybeSingle();
        return data ? { id: data.id } : null;
      },
      findStoreByUrl: async (origin, excludeId) => {
        const { data } = await adminClient
          .from("stores")
          .select("id")
          .eq("custom_storefront_url", origin)
          .neq("id", excludeId)
          .limit(1)
          .maybeSingle();
        return data ? { id: data.id } : null;
      },
      findStoreByProjectId: async (projectId, excludeId) => {
        const { data } = await adminClient
          .from("stores")
          .select("id")
          .eq("hosted_vercel_project_id", projectId)
          .neq("id", excludeId)
          .limit(1)
          .maybeSingle();
        return data ? { id: data.id } : null;
      },
      updateStore: async (id, fields) => {
        const { error } = await adminClient
          .from("stores")
          .update(fields)
          .eq("id", id);
        if (error) throw error;
      },
      logAction: async (input) => {
        await logStoreAction(adminClient, input);
      },
    }
  );

  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminUser();
    const { id: storeId } = await context.params;
    const body = await request.json().catch(() => ({}));
    let targetUrl = typeof body?.url === "string" ? body.url.trim() : "";

    if (!targetUrl) {
      const adminClient = createAdminClient();
      const { data: store } = await adminClient
        .from("stores")
        .select("custom_storefront_url")
        .eq("id", storeId)
        .maybeSingle();
      targetUrl = store?.custom_storefront_url || "";
    }

    if (!targetUrl) {
      return NextResponse.json(
        { reachable: false, error: "No storefront URL linked." },
        { status: 400 }
      );
    }

    let normalizedOrigin: string;
    try {
      normalizedOrigin = normalizeHeadlessUrl(targetUrl, {
        dashboardHost: request.headers.get("host") || undefined,
      });
    } catch (err) {
      if (err instanceof HeadlessLinkError) {
        return NextResponse.json(
          { reachable: false, error: err.message, code: err.code },
          { status: err.status }
        );
      }
      throw err;
    }

    const check = await checkHeadlessReachability(normalizedOrigin);
    return NextResponse.json(check);
  } catch (err) {
    return domainErrorResponse(err);
  }
}
