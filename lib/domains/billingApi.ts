import { DomainServiceError } from "./service";

/** pixeocommerce.com owns checkout and add-on records; both apps share one sign-in. */
export async function callBillingApi(
  path: string,
  method: "POST" | "PATCH",
  accessToken: string,
  body: unknown
): Promise<Record<string, unknown>> {
  const origin = process.env.PIXEO_BILLING_API_ORIGIN || "https://www.pixeocommerce.com";
  let res: Response;
  try {
    res = await fetch(`${origin}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new DomainServiceError("We couldn't reach billing. Please try again shortly.", 502, "BILLING_UNAVAILABLE");
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new DomainServiceError(
      typeof data.error === "string" ? data.error : "Billing could not complete this request.",
      res.status,
      typeof data.code === "string" ? data.code : "BILLING_ERROR"
    );
  }
  return data;
}
