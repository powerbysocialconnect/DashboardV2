import { Metadata } from "next";
import { ManageBookingView } from "@/components/bookings/ManageBookingView";

interface PageProps {
  params: Promise<{ subdomain: string; token: string }>;
}

export const metadata: Metadata = {
  title: "Manage your booking",
  robots: { index: false, follow: false },
};

export default async function ManageBookingPage(props: PageProps) {
  const { subdomain, token } = await props.params;
  return <ManageBookingView subdomain={subdomain} token={token} />;
}
