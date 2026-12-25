import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { planHasBookings } from "@/lib/bookings/plan";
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
  if (!planHasBookings(access.store.current_plan_name)) notFound();

  const admin = createAdminClient();
  const { data: settings } = await admin
    .from("booking_settings")
    .select("enabled")
    .eq("store_id", access.store.id)
    .maybeSingle();

  if (!settings?.enabled) notFound();

  return <VisitorBookingFlow subdomain={subdomain} />;
}
