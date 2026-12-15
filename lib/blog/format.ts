/** Small display helpers shared by the dashboard and the storefront (no server imports). */

/** "14 December 2026". UTC, so the server and the browser print the same day. */
export function formatPostDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Fills "{name}" style placeholders in an owner-editable or theme string. */
export function fillText(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}

/** A category name worth showing: none for a missing category or one literally called "Uncategorised". */
export function realCategoryName(category: { name: string } | null | undefined): string | null {
  const name = category?.name?.trim() ?? "";
  if (!name || /^uncategori[sz]ed$/i.test(name)) return null;
  return name;
}
