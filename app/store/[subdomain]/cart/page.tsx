import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import CartPageClient from "./CartPageClient";

export default async function CartPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const access = await getStorefrontRequest((await params).subdomain);
  if (!access?.client) return null;
  if (access.state === "password_locked") {
    return <p className="p-8 text-center">Checkout is unavailable while this store is password protected.</p>;
  }

  return <CartPageClient />;
}
