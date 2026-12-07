/**
 * What "Set up shipping" creates. The merchant picks their own country (pre-filled with
 * guessStoreCountry), optionally adds "Rest of world". Rates start switched off at 0 so nothing is
 * sold at a placeholder price; the dashboard asks the merchant to set prices and switch them on.
 */
import { REST_OF_WORLD, countryName, isCountryCode } from "./countries";

export interface StarterZone {
  name: string;
  countries: string[];
  position: number;
  rate: { name: string; kind: "flat"; amount: number; active: boolean; position: number };
}

export interface StarterPlan {
  storeCountry: string;
  profile: { name: string; is_default: true };
  zones: StarterZone[];
}

export function starterShippingPlan(country: string, opts: { restOfWorld?: boolean; locale?: string } = {}): StarterPlan {
  const code = (country || "").toUpperCase();
  if (!isCountryCode(code)) throw new Error("Choose the country your store ships from.");
  const zones: StarterZone[] = [
    {
      name: countryName(code, opts.locale),
      countries: [code],
      position: 0,
      rate: { name: "Standard", kind: "flat", amount: 0, active: false, position: 0 },
    },
  ];
  if (opts.restOfWorld) {
    zones.push({
      name: "Rest of world",
      countries: [REST_OF_WORLD],
      position: 1,
      rate: { name: "International", kind: "flat", amount: 0, active: false, position: 0 },
    });
  }
  return { storeCountry: code, profile: { name: "General", is_default: true }, zones };
}
