/** Bag line words and limits, shared by the main buy button and the phone buy bar. */
import { cartLineId } from "../../lib/commerce/cartLine";

type Group = { id: string; name: string; values: { id: string; value: string }[] };

/** The chosen values by option name ("Colour": "Black"), as the bag page reads them. */
export function optionSelections(groups: Group[], picked: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    groups
      .map((g) => [g.name, g.values.find((v) => v.id === picked[g.id])?.value ?? ""])
      .filter(([, value]) => value)
  );
}

/** One more of this choice, or null when the bag already holds all the stock. */
export function stickyBagLine(input: {
  product: { id: string; name: string };
  variantId: string | null;
  selections: Record<string, string>;
  price: number;
  image: string;
  stock: number;
  bag: { id: string; quantity: number }[];
}) {
  const { product, variantId, price, image, stock, bag } = input;
  const id = cartLineId(product.id, variantId);
  if ((bag.find((line) => line.id === id)?.quantity ?? 0) >= stock) return null;
  const selections = variantId ? input.selections : {};
  return {
    id,
    product_id: product.id,
    variant_id: variantId,
    variant_name: Object.values(selections).join(" / ") || null,
    variant_selections: selections,
    name: product.name,
    price,
    image,
    quantity: 1,
  };
}
