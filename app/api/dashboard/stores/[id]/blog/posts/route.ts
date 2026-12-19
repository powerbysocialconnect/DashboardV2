import { NextRequest, NextResponse } from "next/server";
import { storeApiAccess } from "@/lib/portfolio/apiAccess";
import { createPost, listCategories, listPosts } from "@/lib/blog/postsService";

type Props = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, props: Props) {
  const { id } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const [posts, categories] = await Promise.all([listPosts(access.admin, id), listCategories(access.admin, id)]);
  if (!posts.ok) return NextResponse.json({ error: posts.error }, { status: posts.status });
  if (!categories.ok) return NextResponse.json({ error: categories.error }, { status: categories.status });
  return NextResponse.json({ posts: posts.value, categories: categories.value });
}

export async function POST(request: NextRequest, props: Props) {
  const { id } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const { data: store } = await access.admin.from("stores").select("name").eq("id", id).maybeSingle();
  const result = await createPost(access.admin, id, await request.json().catch(() => null), {
    defaultAuthor: store?.name ?? "",
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ post: result.value }, { status: 201 });
}
