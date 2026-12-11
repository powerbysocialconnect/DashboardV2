export interface NewsletterFormConfig {
  visible: boolean;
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
    if (url.protocol === "http:" || url.protocol === "https:") action = candidate;
  } catch {
    action = undefined;
  }

  const configuredFieldName =
    typeof settings.newsletterFieldName === "string" ? settings.newsletterFieldName.trim() : "";

  return {
    visible: isPreview || Boolean(action),
    action: isPreview ? undefined : action,
    fieldName: configuredFieldName || "email",
  };
}
