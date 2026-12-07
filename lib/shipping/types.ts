export type ShippingRateKind = "flat" | "weight" | "price" | "free_over" | "local_delivery" | "pickup";

export interface ShippingRate {
  id: string;
  name: string;
  kind: ShippingRateKind | string;
  amount: number | string;
  min_value: number | string | null;
  max_value: number | string | null;
  free_over_amount: number | string | null;
  estimated_days: string | null;
  pickup_location_id: string | null;
  active: boolean;
  position: number;
}

export interface ShippingZone {
  id: string;
  name: string;
  countries: string[];
  postcode_patterns: string[];
  position: number;
  rates: ShippingRate[];
}

export interface ShippingProfile {
  id: string;
  is_default: boolean;
  zones: ShippingZone[];
}

export interface Destination {
  country: string;
  postcode?: string | null;
}
