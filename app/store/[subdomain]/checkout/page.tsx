import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import CheckoutPageClient from "./CheckoutPageClient";

export default async function CheckoutPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const access = await getStorefrontRequest((await params).subdomain);
  if (!access?.client) return null;
  if (access.state === "password_locked") {
    return <p className="p-8 text-center">Checkout is unavailable while this store is password protected.</p>;
  }

  return <CheckoutPageClient />;
}
