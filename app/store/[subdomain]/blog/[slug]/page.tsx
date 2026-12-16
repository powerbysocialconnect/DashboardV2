import { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { PortfolioShell } from "@/components/portfolio/PortfolioShell";
import { PageViewSlot } from "@/components/themes/shared/pageViews";
import { blogIsOpen } from "@/lib/blog/blogRoute";
import PostView from "@/components/blog/PostView";
import { THEME_BLOG_VIEWS } from "@/components/blog/themeViews";
import { loadPost } from "@/lib/blog/loadPosts";
import { canPreviewPosts, jsonLd, publicStoreOrigin, storePathPrefix } from "@/lib/blog/storefrontBlog";
import { loadProjects } from "@/lib/portfolio/loadProjects";
import { createAdminClient } from "@/lib/supabase/server";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";

interface PageProps {
  params: Promise<{ subdomain: string; slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}

/** Owner or admin looking at a draft: read with the service client, never public. */
async function lookup(props: PageProps) {
  const { subdomain, slug } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  const wantsPreview = (await props.searchParams).preview === "true";
  const preview = wantsPreview && (await canPreviewPosts(access.store.owner_id));
  const client = preview ? createAdminClient() : access.client;
  const found = await loadPost(client, access.store.id, slug, { preview });
  return { access, subdomain, found, preview };
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { subdomain } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  const result = await lookup(props);
  if (!result || result.found?.kind !== "post" || result.preview) return storefrontNoIndex;
  const { post } = result.found;
  const title = post.seoTitle || `${post.title} | ${access.store.name}`;
  const description = post.seoDescription || post.summary || undefined;
  const image = post.shareImageUrl || post.coverUrl;
  return {
    title,
    description,
    alternates: { canonical: `${await publicStoreOrigin(access.store)}/blog/${post.slug}` },
    openGraph: {
      title: post.seoTitle || post.title,
      description,
      type: "article",
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      authors: post.authorName ? [post.authorName] : undefined,
      images: image ? [image] : undefined,
    },
  };
}

export default async function BlogPostPage(props: PageProps) {
  const result = await lookup(props);
  if (!result) return null;
  const { access, subdomain, found, preview } = result;
  if (!(await blogIsOpen(access, preview))) notFound();
  if (!found) notFound();
  if (found.kind === "moved") {
    // The post got a new web address: send old links (and search engines) there.
    permanentRedirect(`${await storePathPrefix(subdomain)}/blog/${found.slug}`);
  }
  const catalog = await getStorefrontCatalog(subdomain);
  if (!catalog || !access.client) notFound();

  const { post, more } = found;
  const origin = await publicStoreOrigin(access.store);
  const url = `${origin}/blog/${post.slug}`;
  const image = post.shareImageUrl || post.coverUrl;
  const schema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    mainEntityOfPage: url,
    ...(post.authorName ? { author: { "@type": "Person", name: post.authorName } } : {}),
    ...(image ? { image: image.startsWith("/") ? `${origin}${image}` : image } : {}),
  };

  const View = THEME_BLOG_VIEWS[catalog.config.themeConfig?.theme_code || "core"]?.Post ?? PostView;

  return (
    <PortfolioShell access={access} catalog={catalog} projects={await loadProjects(access.client, access.store.id)}>
      {!preview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />}
      <PageViewSlot view="post" data={{ post, more, url, preview }}>
        <View post={post} more={more} url={url} preview={preview} />
      </PageViewSlot>
    </PortfolioShell>
  );
}
