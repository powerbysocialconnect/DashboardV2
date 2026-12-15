import { NextRequest, NextResponse } from "next/server";
import { storeApiAccess } from "@/lib/portfolio/apiAccess";
import { deleteProject, updateProject } from "@/lib/portfolio/projectsService";

type Props = { params: Promise<{ id: string; projectId: string }> };

export async function PATCH(request: NextRequest, props: Props) {
  const { id, projectId } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const result = await updateProject(access.admin, id, projectId, await request.json().catch(() => null));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ project: result.value });
}

export async function DELETE(_request: NextRequest, props: Props) {
  const { id, projectId } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const result = await deleteProject(access.admin, id, projectId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ success: true });
}
