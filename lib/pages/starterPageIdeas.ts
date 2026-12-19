/** One-click starting points for an empty Pages tab (plain titles only; the owner writes the words). */
export const STARTER_PAGE_IDEAS: { title: string }[] = [
  { title: "About us" },
  { title: "Contact" },
  { title: "Delivery and returns" },
  { title: "Privacy policy" },
];

/** A website has no delivery or returns, so its starters are About, Contact, Work and Privacy. */
export function starterPageIdeas(isSiteMode: boolean | null | undefined): { title: string }[] {
  if (!isSiteMode) return STARTER_PAGE_IDEAS;
  return [{ title: "About me" }, { title: "Contact" }, { title: "My work" }, { title: "Privacy policy" }];
}
