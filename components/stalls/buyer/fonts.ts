import { Inter } from "next/font/google";

const body = Inter({ subsets: ["latin"], variable: "--buy-body", display: "swap" });

/** Goes on the same element as `pc-buy`. */
export const buyFonts = body.variable;
