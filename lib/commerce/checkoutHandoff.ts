/**
 * What the bag knew about delivery when the shopper pressed pay on a store that uses the checkout page.
 * The page starts from the same country and postcode and keeps the delivery choice only if the server
 * still offers it for that address; nothing here is trusted for prices.
 */
export type CheckoutHandoff = { country: string; postcode: string; rateId: string };

const key = (subdomain: string) => `pc-checkout-handoff:${subdomain}`;

export function saveCheckoutHandoff(subdomain: string, h: CheckoutHandoff): void {
  try {
    sessionStorage.setItem(key(subdomain), JSON.stringify(h));
  } catch {
    /* storage unavailable: the page simply starts empty */
  }
}

export function readCheckoutHandoff(subdomain: string): CheckoutHandoff | null {
  try {
    const raw = sessionStorage.getItem(key(subdomain));
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || typeof v !== "object") return null;
    return {
      country: typeof v.country === "string" ? v.country.slice(0, 2).toUpperCase() : "",
      postcode: typeof v.postcode === "string" ? v.postcode.slice(0, 16) : "",
      rateId: typeof v.rateId === "string" ? v.rateId.slice(0, 80) : "",
    };
  } catch {
    return null;
  }
}

/** Keep the carried choice only while it is still on offer; otherwise ask again (empty). */
export function keepIfOffered(rateId: string, offered: string[]): string {
  return rateId && offered.includes(rateId) ? rateId : "";
}
