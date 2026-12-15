/**
 * Short name for the theme editor's parts list. The list is already grouped
 * under Header / "<Page> page" / Footer, so "Home: about" reads as "About" and
 * "Services (home and Services page)" reads as "Services". The full name stays
 * in the row's tooltip.
 */
export function shortPartLabel(label: string): string {
  const short = label
    .replace(/^(home|about|services|work|contact|product|cart)(\s+page)?\s*:\s*/i, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();
  if (!short) return label;
  return short.charAt(0).toUpperCase() + short.slice(1);
}
