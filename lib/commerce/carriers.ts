export interface CarrierInfo {
  name: string;
  trackingUrlTemplate: string | null;
}

export const SUPPORTED_CARRIERS: CarrierInfo[] = [
  { name: "Royal Mail", trackingUrlTemplate: "https://www.royalmail.com/track-your-item#/tracking-results/{tracking}" },
  { name: "DPD", trackingUrlTemplate: "https://www.dpd.co.uk/apps/tracking/?reference={tracking}" },
  { name: "Evri", trackingUrlTemplate: "https://www.evri.com/track/parcel/{tracking}" },
  { name: "UPS", trackingUrlTemplate: "https://www.ups.com/track?tracknum={tracking}" },
  { name: "DHL", trackingUrlTemplate: "https://www.dhl.com/en/express/tracking.html?AWB={tracking}" },
  { name: "FedEx", trackingUrlTemplate: "https://www.fedex.com/fedextrack/?trknbr={tracking}" },
  { name: "USPS", trackingUrlTemplate: "https://tools.usps.com/go/TrackConfirmAction?tLabels={tracking}" },
  { name: "Yodel", trackingUrlTemplate: "https://www.yodel.co.uk/tracking/{tracking}" },
  { name: "Canada Post", trackingUrlTemplate: "https://www.canadapost-postescanada.ca/track-reperage/en#/search?searchFor={tracking}" },
  { name: "Australia Post", trackingUrlTemplate: "https://auspost.com.au/mypost/track/#/details/{tracking}" },
  { name: "Other", trackingUrlTemplate: null },
];

export function buildTrackingUrl(
  carrier?: string | null,
  trackingNumber?: string | null,
  customUrl?: string | null
): string | null {
  const trimmedCustom = customUrl?.trim();
  if (trimmedCustom && /^https?:\/\//i.test(trimmedCustom)) {
    return trimmedCustom;
  }

  const trimmedTracking = trackingNumber?.trim();
  if (!carrier || !trimmedTracking) return null;

  const match = SUPPORTED_CARRIERS.find(
    (c) => c.name.toLowerCase() === carrier.trim().toLowerCase()
  );
  if (!match?.trackingUrlTemplate) return null;

  return match.trackingUrlTemplate.replace(
    "{tracking}",
    encodeURIComponent(trimmedTracking)
  );
}
