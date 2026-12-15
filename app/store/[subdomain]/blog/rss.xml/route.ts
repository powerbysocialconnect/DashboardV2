import { NextRequest, NextResponse } from "next/server";
import { blogIsOpen } from "@/lib/blog/blogRoute";
import { loadLatestPosts } from "@/lib/blog/loadPosts";
import { publicStoreOrigin } from "@/lib/blog/storefrontBlog";
import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { isStorePubliclyAccessible } from "@/lib/stores/storeState";

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export async function GET(_request: NextRequest, props: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  // Only a store anyone can open has a public feed; password and paused stores answer 404.
  if (!access?.client || !isStorePubliclyAccessible(access.state)) {
    return new NextResponse("Not found", { status: 404 });
  }
  if (!(await blogIsOpen(access))) return new NextResponse("Not found", { status: 404 });
  const origin = await publicStoreOrigin(access.store);
  const posts = await loadLatestPosts(access.client, access.store.id, 12);
  const items = posts
    .map(
      (p) => `<item>
<title>${escapeXml(p.title)}</title>
<link>${escapeXml(`${origin}/blog/${p.slug}`)}</link>
<guid isPermaLink="true">${escapeXml(`${origin}/blog/${p.slug}`)}</guid>
<pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>
${p.summary ? `<description>${escapeXml(p.summary)}</description>\n` : ""}</item>`
    )
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${escapeXml(access.store.name)}</title>
<link>${escapeXml(`${origin}/blog`)}</link>
<description>${escapeXml(access.store.description || access.store.name)}</description>
${items}
</channel></rss>`;
  return new NextResponse(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=600" },
  });
}
