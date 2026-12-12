import { redirect } from "next/navigation";

/**
 * The bag (drawer or cart page) goes straight to Stripe, which collects name, email, phone and
 * address. /checkout lands on the cart page, where the bag is still intact. The page code
 * (CheckoutPageClient) is kept for the Pro and Custom plan option.
 */
export default async function CheckoutPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const subdomain = (await params).subdomain;
  redirect(`/store/${subdomain}/cart`);
}
