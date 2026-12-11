export function resolveOptionalCopy(value: unknown, fallback?: unknown): string {
  const saved = typeof value === "string" ? value.trim() : "";
  return saved || (typeof fallback === "string" ? fallback.trim() : "");
}
