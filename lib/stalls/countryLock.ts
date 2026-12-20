import { currencyForCountry, stallCurrencyOf } from "./currencies";

export const COUNTRY_LOCKED_MESSAGE =
  "Your country can't be changed now because your stall already has orders. Contact support if you need to change it.";

/** True when moving the stall to `newCountry` would change the currency buyers pay in. */
export function countryChangeChangesCurrency(
  store: { country?: string | null; stall_shipping_config?: unknown },
  newCountry: string
): boolean {
  return stallCurrencyOf(store).currency !== currencyForCountry(newCountry);
}

/** Whether the stall has any order row at all (any status, including refunded). */
export async function stallHasOrders(
  admin: { from: (table: string) => any },
  storeId: string
): Promise<boolean> {
  const { count, error } = await admin.from("orders").select("id", { count: "exact", head: true }).eq("store_id", storeId);
  // If the check itself fails, keep the country locked rather than risk changing a currency under live orders.
  if (error) return true;
  return (count ?? 0) > 0;
}
