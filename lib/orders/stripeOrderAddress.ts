/**
 * What the order record keeps about where it goes and who to reach, taken only from what Stripe
 * collected on its payment page (there is no PixeoCommerce checkout form any more).
 *  - Delivery orders use the shipping address and the recipient name entered there.
 *  - Pickup orders collect no shipping address, so the billing address is kept instead.
 * Name and phone are added next to the address fields; existing readers ignore keys they do not know.
 */
export interface StripeAddressLike {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
}

export interface StripeSessionContact {
  shipping_details?: { name?: string | null; address?: StripeAddressLike | null } | null;
  customer_details?: {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: StripeAddressLike | null;
  } | null;
}

export function orderAddressFromSession(session: StripeSessionContact): Record<string, unknown> | null {
  const shipping = session.shipping_details;
  const customer = session.customer_details;
  const address = shipping?.address || customer?.address || null;
  if (!address) return null;
  const name = (shipping?.address ? shipping.name : null) || customer?.name || null;
  const phone = customer?.phone || null;
  return { ...address, ...(name ? { name } : {}), ...(phone ? { phone } : {}) };
}
