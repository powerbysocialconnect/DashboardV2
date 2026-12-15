/** The line about money in the dialogs that delete a site for good. Both apps have a copy: keep them the same. */
import type { CloseResult } from "./closeSiteSubscription";

export type DeletePreview = { result: CloseResult; endsAt: string | null };

const NO_REFUND = "No refund for the remaining time.";

export function deletePlanNote(preview: DeletePreview | "loading" | "failed"): string {
  if (preview === "loading") return "Checking its plan…";
  if (preview === "failed") {
    return `We could not check its plan. A paid plan stays active until the end of the paid period and won't renew. ${NO_REFUND}`;
  }
  switch (preview.result) {
    case "stopped": {
      const until = preview.endsAt
        ? new Date(preview.endsAt).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "long", year: "numeric" })
        : "the end of the paid period";
      return `Its plan stays active until ${until} and won't renew. ${NO_REFUND}`;
    }
    case "kept":
      return "Its plan also pays for another site of this owner, so that plan keeps running and renewing.";
    case "ended":
      return "Its plan is not paid, so it ends now.";
    case "none":
      return "It has no running plan, so there is nothing to cancel.";
  }
}
