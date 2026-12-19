import { Metadata } from "next";
import { notFound } from "next/navigation";
import StorePageRoute, { generateMetadata as ownerPageMetadata } from "../[slug]/page";
import { pageIsVisible } from "@/lib/stores/pageVisibility";
import { getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";

interface PageProps {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<{ preview?: string }>;
}

const asOwnerPage = (props: PageProps, subdomain: string) => ({
  params: Promise.resolve({ subdomain, slug: "work" }),
  searchParams: props.searchParams,
});

async function loadWorkPage(subdomain: string) {
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  const { data } = await access.client
    .from("store_pages")
    .select("id, is_published")
    .eq("store_id", access.store.id)
    .eq("slug", "work")
    .maybeSingle();
  return { access, page: data };
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { subdomain } = await props.params;
  const loaded = await loadWorkPage(subdomain);
  if (!loaded || loaded.access.state === "password_locked") return storefrontNoIndex;
  const isPreview = (await props.searchParams).preview === "true" && (await loaded.access.isAdmin());
  if (!pageIsVisible(loaded.page, isPreview)) {
    return { title: `${loaded.access.store.name} - Page Not Found` };
  }
  return ownerPageMetadata(asOwnerPage(props, subdomain));
}

export default async function WorkPage(props: PageProps) {
  const { subdomain } = await props.params;
  const loaded = await loadWorkPage(subdomain);
  if (!loaded) return null;
  const isPreview = (await props.searchParams).preview === "true" && (await loaded.access.isAdmin());
  if (!pageIsVisible(loaded.page, isPreview)) notFound();
  return StorePageRoute(asOwnerPage(props, subdomain));
}
