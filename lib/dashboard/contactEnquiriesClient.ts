/**
 * Browser side of the website contact-form alerts. The badge in the menu, the home card and
 * the messages page all listen for ENQUIRIES_CHANGED_EVENT so they refresh together.
 */
export const ENQUIRIES_CHANGED_EVENT = "pixeo:contact-enquiries-changed";

export function notifyEnquiriesChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ENQUIRIES_CHANGED_EVENT));
  }
}

/** Unread enquiry count for a store; 0 when the request fails (the alert is simply not shown). */
export async function fetchUnreadEnquiryCount(storeId: string): Promise<number> {
  try {
    const res = await fetch(`/api/dashboard/stores/${storeId}/contact-messages/unread-count`, {
      cache: "no-store",
    });
    if (!res.ok) return 0;
    const json = (await res.json()) as { count?: unknown };
    return typeof json.count === "number" ? json.count : 0;
  } catch {
    return 0;
  }
}

/** Marks the store's unread enquiries as read on the server, then tells every alert to refresh. */
export async function markEnquiriesRead(storeId: string): Promise<void> {
  const res = await fetch(`/api/dashboard/stores/${storeId}/contact-messages/mark-read`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(`mark-read failed: ${res.status}`);
  notifyEnquiriesChanged();
}
