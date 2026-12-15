import { NextRequest, NextResponse } from "next/server";
import { storeApiAccess } from "@/lib/portfolio/apiAccess";
import { deletePost, getPost, updatePost } from "@/lib/blog/postsService";

type Props = { params: Promise<{ id: string; postId: string }> };

export async function GET(_request: NextRequest, props: Props) {
  const { id, postId } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const result = await getPost(access.admin, id, postId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ post: result.value });
}

export async function PATCH(request: NextRequest, props: Props) {
  const { id, postId } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const result = await updatePost(access.admin, id, postId, await request.json().catch(() => null));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ post: result.value });
}

export async function DELETE(_request: NextRequest, props: Props) {
  const { id, postId } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const result = await deletePost(access.admin, id, postId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ success: true });
}
