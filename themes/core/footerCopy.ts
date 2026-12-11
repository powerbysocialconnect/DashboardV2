export function resolveOptionalCopy(value: unknown, fallback?: unknown): string {
  const resolved = value ?? fallback;
  return typeof resolved === "string" ? resolved.trim() : "";
}
