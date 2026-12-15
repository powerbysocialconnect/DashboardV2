/**
 * Portfolio sections are drawn by the page components (HomePage, AboutPage, and so on), so the
 * shared SectionRenderer has nothing to do for them. This is the single list of the theme's own
 * section types; the theme contract check uses it to confirm each one has a renderer.
 */
export function isPortfolioSection(type: string | undefined): boolean {
  switch (type) {
    case "groundwork_hero":
    case "groundwork_clients":
    case "groundwork_about_intro":
    case "groundwork_selected_work":
    case "groundwork_services":
    case "groundwork_band":
    case "groundwork_reviews":
    case "groundwork_latest_posts":
    case "groundwork_cta":
    case "groundwork_about_page":
    case "groundwork_skills":
    case "groundwork_experience":
    case "groundwork_services_page":
    case "groundwork_process":
    case "groundwork_faq":
    case "groundwork_work_page":
    case "groundwork_project_page":
    case "groundwork_contact_page":
      return true;
    default:
      return false;
  }
}
