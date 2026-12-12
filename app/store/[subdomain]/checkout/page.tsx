import { redirect } from "next/navigation";

/**
 * There is no PixeoCommerce checkout page any more: the bag (drawer or cart page) goes straight to
 * Stripe, which collects name, email, phone and address. Old /checkout links and bookmarks land on
 * the cart page, where the bag is still intact.
 */
export default async function CheckoutPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const subdomain = (await params).subdomain;
  redirect(`/store/${subdomain}/cart`);
}
