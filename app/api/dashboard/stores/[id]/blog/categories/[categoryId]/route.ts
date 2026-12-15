import { NextRequest, NextResponse } from "next/server";
import { storeApiAccess } from "@/lib/portfolio/apiAccess";
import { deleteCategory, renameCategory } from "@/lib/blog/postsService";

type Props = { params: Promise<{ id: string; categoryId: string }> };

export async function PATCH(request: NextRequest, props: Props) {
  const { id, categoryId } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const result = await renameCategory(access.admin, id, categoryId, await request.json().catch(() => null));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ category: result.value });
}

export async function DELETE(_request: NextRequest, props: Props) {
  const { id, categoryId } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const result = await deleteCategory(access.admin, id, categoryId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ success: true });
}
