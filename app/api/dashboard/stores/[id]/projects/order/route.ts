import { NextRequest, NextResponse } from "next/server";
import { storeApiAccess } from "@/lib/portfolio/apiAccess";
import { reorderProjects } from "@/lib/portfolio/projectsService";

export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const body = await request.json().catch(() => null);
  const result = await reorderProjects(access.admin, id, body?.ids);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ success: true });
}
