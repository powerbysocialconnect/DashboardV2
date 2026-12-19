export const NEWSLETTER_CLOSED_TEXT = "Sign-ups open soon.";

export interface NewsletterFormConfig {
  visible: boolean;
  /** Live store with no sign-up URL: the form shows, but a submit only says sign-ups open soon. */
  closed: boolean;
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

  // Founder rule: a live store keeps every demo section. Without a sign-up URL the form
  // stays visible and says so honestly on submit; it never fakes a sign-up.
  return {
    visible: true,
    closed: !isPreview && !action,
    action: isPreview ? undefined : action,
    fieldName: configuredFieldName || "email",
  };
}
