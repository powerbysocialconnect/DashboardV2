import { NextRequest, NextResponse } from "next/server";
import { storeApiAccess } from "@/lib/portfolio/apiAccess";
import { createProject, listProjects } from "@/lib/portfolio/projectsService";

type Props = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, props: Props) {
  const { id } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const result = await listProjects(access.admin, id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ projects: result.value });
}

export async function POST(request: NextRequest, props: Props) {
  const { id } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const result = await createProject(access.admin, id, await request.json().catch(() => null));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ project: result.value }, { status: 201 });
}
