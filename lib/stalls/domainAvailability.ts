/**
 * Best-effort "is this name free?" for domains we register by hand. It asks the public RDAP service
 * (no account, no cost): found = taken, not found = probably free, anything else = we do not know.
 * Never a promise: the screen says "we confirm after you pay, and refund in full if we cannot register it".
 */
export type Availability = "available" | "taken" | "unconfirmed";
export type AvailabilityProbe = (domain: string) => Promise<Availability>;

export const rdapProbe: AvailabilityProbe = async (domain) => {
  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(3500),
      headers: { Accept: "application/rdap+json, application/json" },
    });
    if (res.status === 200) return "taken";
    if (res.status === 404) return "available";
    return "unconfirmed";
  } catch {
    return "unconfirmed";
  }
};
