/**
 * One place for the "is this a safe local path or link" rule.
 *
 * A single leading "/" is a path on this site. "//host" and "/\host" are read
 * by browsers as a link to another site, so they are refused.
 */

/**
 * True for "/", "/x" and "/page"; false for "//host", "/\host", "https://host" and "x".
 * Tab, newline and carriage return are refused too: browsers drop them from a URL,
 * so "/<tab>/host" would become "//host".
 */
export function isSafeRelativePath(value: string): boolean {
  return value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") && !/[\t\n\r]/.test(value);
}

/** A site path with no spaces, or an http(s) link with no spaces. Used for picture and logo addresses. */
export function isSafeAssetUrl(value: string): boolean {
  if (isSafeRelativePath(value)) return !/\s/.test(value);
  return /^https?:\/\/\S+$/.test(value);
}
