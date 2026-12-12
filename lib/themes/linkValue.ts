export type LinkTargetType = "page" | "category" | "product" | "custom";

export interface StructuredLinkValue {
  type: LinkTargetType;
  id?: string | null;
  url: string;
  label?: string;
}

const SAFE_RELATIVE_URL_RE = /^\/(?![/\\])[^\s]*$/;
const SAFE_HASH_URL_RE = /^#[a-zA-Z0-9_-][a-zA-Z0-9_.:-]*$/;
const SAFE_PROTOCOL_URL_RE = /^(https?:\/\/[^\s]+|mailto:[^\s]+|tel:[+\d().\-\s]+)$/i;

/**
 * Validates that a storefront link URL cannot execute script or perform
 * protocol-relative open redirects. Empty string is allowed (optional link).
 */
export function isSafeLinkUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (SAFE_RELATIVE_URL_RE.test(trimmed)) return true;
  if (SAFE_HASH_URL_RE.test(trimmed)) return true;
  if (SAFE_PROTOCOL_URL_RE.test(trimmed)) return true;
  return false;
}

/**
 * Resolves either a legacy plain string URL or a StructuredLinkValue object
 * into a safe storefront URL string.
 */
export function resolveLinkUrl(
  value: string | StructuredLinkValue | null | undefined
): string {
  if (!value) return "";
  const raw = typeof value === "string" ? value : typeof value.url === "string" ? value.url : "";
  const trimmed = raw.trim();
  return isSafeLinkUrl(trimmed) ? trimmed : "";
}

export function normalizeLinkValue(
  value: string | StructuredLinkValue | null | undefined
): StructuredLinkValue {
  if (!value) {
    return { type: "custom", id: null, url: "" };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return { type: "custom", id: null, url: isSafeLinkUrl(trimmed) ? trimmed : "" };
  }
  const type: LinkTargetType =
    value.type === "page" ||
    value.type === "category" ||
    value.type === "product" ||
    value.type === "custom"
      ? value.type
      : "custom";
  const url = typeof value.url === "string" && isSafeLinkUrl(value.url.trim()) ? value.url.trim() : "";
  return {
    type,
    id: value.id ?? null,
    url,
    ...(value.label ? { label: value.label } : {}),
  };
}
