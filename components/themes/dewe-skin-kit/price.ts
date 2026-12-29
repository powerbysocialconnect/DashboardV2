import { formatPrice } from "@/lib/currency";

/** The store-currency price as the design prints it: whole amounts without the ".00". */
export const dewePrice = (price: number, currency: string) => formatPrice(price, currency).replace(/\.00$/, "");
