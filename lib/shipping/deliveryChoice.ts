/**
 * Does the shopper have a delivery decision to make for this bag? Used by "Buy now": when
 * nothing needs choosing it goes straight to Stripe, otherwise it opens the bag so the shopper
 * can choose first. Takes the shipping-quote route's answer as it is.
 */
export interface QuoteAnswer {
  ok?: boolean;
  reason?: string;
  options?: { rateId: string }[];
  countries?: string[];
  postcodeCountries?: string[];
  dest?: { country?: string | null } | null;
}

export function deliveryChoiceNeeded(data: QuoteAnswer | null | undefined): boolean {
  if (!data) return true;
  if (data.ok === false) return data.reason !== "nothing_to_ship";
  if (data.ok !== true) return true;
  const dest = (data.dest?.country || "").toUpperCase();
  return (
    (data.options?.length ?? 0) !== 1 ||
    (data.countries?.length ?? 0) > 1 ||
    (data.postcodeCountries || []).map((c) => c.toUpperCase()).includes(dest)
  );
}
