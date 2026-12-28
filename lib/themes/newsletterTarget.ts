export const NEWSLETTER_CLOSED_TEXT = "Sign-ups are closed right now.";

export interface NewsletterFormConfig {
  visible: boolean;
  /** Live sites always accept sign-ups into PixeoCommerce's own subscriber list. */
  closed: boolean;
  /** Optional advanced external HTTPS endpoint to also forward sign-ups to. */
  action?: string;
  fieldName: string;
}

export function resolveNewsletterFormConfig(
  settings: Record<string, unknown>,
  isPreview: boolean
): NewsletterFormConfig {
  const candidate = typeof settings.newsletterAction === "string" ? settings.newsletterAction.trim() : "";
  let action: string | undefined;

  try {
    const url = new URL(candidate);
    if (url.protocol === "https:") action = candidate;
  } catch {
    action = undefined;
  }

  const configuredFieldName =
    typeof settings.newsletterFieldName === "string" ? settings.newsletterFieldName.trim() : "";

  return {
    visible: true,
    closed: false,
    action: isPreview ? undefined : action,
    fieldName: configuredFieldName || "email",
  };
}
