/**
 * Extracts a human-readable string from an API error payload.
 *
 * Headless routes return errors as `{ error: { code, message } }`. Passing that
 * object straight to `toast.error()` makes React throw ("Objects are not valid
 * as a React child") and replaces the page with the error boundary.
 *
 * Accepts a full response body or an already-unwrapped error value and always
 * returns a string, so a toast can render it.
 */
export function readErrorMessage(payload: unknown, fallback: string): string {
  const message = extract(payload);
  return message || fallback;
}

function extract(value: unknown, depth = 0): string {
  if (typeof value === "string") {
    return value.trim();
  }
  if (!value || typeof value !== "object" || depth > 2) {
    return "";
  }

  const record = value as Record<string, unknown>;
  // Prefer an explicit message, then an `error` field that may hold a string
  // or another { code, message } object.
  for (const key of ["message", "error"] as const) {
    if (!(key in record)) continue;
    const nested = extract(record[key], depth + 1);
    if (nested) return nested;
  }

  return "";
}
