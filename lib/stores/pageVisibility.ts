/**
 * Who may open a page that is not shown to visitors yet.
 *
 * A page the owner has not shown to visitors (is_published = false) is "not found" for everyone
 * except the owner's own preview. Every public page lookup goes through this one function, so a
 * hidden page cannot be reached by guessing its address.
 */
export interface PageQuery<Q> {
  eq(column: string, value: unknown): Q;
}

export function applyPageVisibility<Q extends PageQuery<Q>>(query: Q, ownerPreview: boolean): Q {
  return ownerPreview ? query : query.eq("is_published", true);
}

/** The same rule for a row already in memory. */
export function pageIsVisible(page: { is_published?: boolean | null } | null | undefined, ownerPreview: boolean): boolean {
  if (!page) return false;
  return ownerPreview || page.is_published === true;
}
