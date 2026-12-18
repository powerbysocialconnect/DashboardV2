/**
 * Fold Café sections are drawn by the page components (HomePage, MenuPage, AboutPage, VisitPage, ContactPage).
 * This is the single list of the theme's own section types; the theme contract check uses it to confirm each one has a renderer.
 */
export function isFoldSection(type: string | undefined): boolean {
  switch (type) {
    case "fold_hero":
    case "fold_story":
    case "fold_menu_preview":
    case "fold_pillars":
    case "fold_gallery":
    case "fold_reviews":
    case "fold_latest_posts":
    case "fold_banner":
    case "fold_menu_hero":
    case "fold_menu_allergens":
    case "fold_menu_banner":
    case "fold_about_hero":
    case "fold_about_story":
    case "fold_about_team":
    case "fold_about_pillars":
    case "fold_about_gallery":
    case "fold_about_reviews":
    case "fold_about_banner":
    case "fold_visit_hero":
    case "fold_visit_booking":
    case "fold_visit_map":
    case "fold_visit_faq":
    case "fold_visit_banner":
    case "fold_contact_hero":
    case "fold_contact_form":
    case "fold_contact_help":
    case "fold_contact_faq":
      return true;
    default:
      return false;
  }
}
