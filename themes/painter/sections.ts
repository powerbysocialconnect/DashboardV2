/**
 * Portfolio sections are drawn by the page components (HomePage, AboutPage, and so on), so the
 * shared SectionRenderer has nothing to do for them. This is the single list of the theme's own
 * section types; the theme contract check uses it to confirm each one has a renderer.
 */
export function isPainterSection(type: string | undefined): boolean {
  switch (type) {
    case "painter_hero":
    case "painter_trust":
    case "painter_services":
    case "painter_featured":
    case "painter_recent_projects":
    case "painter_process":
    case "painter_reviews":
    case "painter_faq":
    case "painter_areas":
    case "painter_latest_posts":
    case "painter_cta":
    case "painter_about_page":
    case "painter_services_page":
    case "painter_work_page":
    case "painter_project_page":
    case "painter_contact_page":
      return true;
    default:
      return false;
  }
}
