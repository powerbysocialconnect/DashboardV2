import { Inter, Playfair_Display } from "next/font/google";

const head = Playfair_Display({ subsets: ["latin"], weight: "700", variable: "--buy-head", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--buy-body", display: "swap" });

/** Goes on the same element as `pc-buy`. */
export const buyFonts = `${head.variable} ${body.variable}`;
