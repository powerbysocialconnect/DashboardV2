import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { isBookingsLive } from "@/lib/bookings/live";
import { freeExpiredSlotsForWebsite } from "@/lib/bookings/payments";
import { createAdminClient } from "@/lib/supabase/server";
import { VisitorBookingFlow } from "@/components/bookings/VisitorBookingFlow";

interface PageProps {
  params: Promise<{ subdomain: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { subdomain } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.store || access.state === "password_locked") return storefrontNoIndex;
  return {
    title: `Book an appointment | ${access.store.name}`,
  };
}

export default async function StoreBookPage(props: PageProps) {
  const { subdomain } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.store) notFound();

  const admin = createAdminClient();
  const live = await isBookingsLive(admin, access.store);
  if (!live) notFound();

  await freeExpiredSlotsForWebsite(admin, access.store.id);

  return <VisitorBookingFlow subdomain={subdomain} />;
}
