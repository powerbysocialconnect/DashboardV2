import { redirect } from "next/navigation";
import { BookingsAddonOffer } from "@/components/bookings/BookingsAddonOffer";
import { OwnerBookingsWorkspace } from "@/components/bookings/OwnerBookingsWorkspace";
import { resolveDashboardStoreId } from "@/lib/admin/editStoreServer";
import { confirmBookingsAddonCheckout, loadAddonStore, readBookingsAddonState } from "@/lib/billing/bookingsAddon";
import { canUseBookingsAddon } from "@/lib/bookings/addon";
import { hasBookingData } from "@/lib/bookings/serverAuth";
import { stripe } from "@/lib/stripe";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** With the add-on: the workspace. After it ended: the same bookings, without anything new. Never had it: the offer. */
export default async function DashboardBookingsPage(props: {
  searchParams: Promise<{ addon_session?: string | string[]; addon?: string | string[]; stripe?: string | string[] }>;
}) {
  const params = await props.searchParams;
  const { data } = await (await createServerSupabaseClient()).auth.getUser();
  if (!data.user) redirect("/login");

  const admin = createAdminClient();
  const { storeId } = await resolveDashboardStoreId(data.user.id, admin);
  if (!storeId) redirect("/dashboard");

  if (typeof params.addon_session === "string") {
    let confirmed = true;
    try {
      await confirmBookingsAddonCheckout(admin, stripe, storeId, params.addon_session);
    } catch (error) {
      console.error("[bookings-addon] could not confirm the checkout", error);
      confirmed = false;
    }
    redirect(confirmed ? "/dashboard/bookings" : "/dashboard/bookings?addon=pending");
  }

  const store = await loadAddonStore(admin, storeId);
  if (!store || !canUseBookingsAddon(store)) redirect("/dashboard");

  const state = await readBookingsAddonState(stripe, store, store.owner_id === data.user.id);
  if (state.on) return <OwnerBookingsWorkspace stripeReturn={typeof params.stripe === "string" ? params.stripe : undefined} />;

  const addon = { storeId, state, pending: params.addon === "pending" };
  if (await hasBookingData(admin, storeId)) return <OwnerBookingsWorkspace ended={addon} />;
  const { data: site } = await admin.from("stores").select("name").eq("id", storeId).maybeSingle();
  return <BookingsAddonOffer {...addon} siteName={site?.name ?? ""} />;
}
