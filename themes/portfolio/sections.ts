/**
 * Portfolio sections are drawn by the page components (HomePage, AboutPage, and so on), so the
 * shared SectionRenderer has nothing to do for them. This is the single list of the theme's own
 * section types; the theme contract check uses it to confirm each one has a renderer.
 */
export function isPortfolioSection(type: string | undefined): boolean {
  switch (type) {
    case "portfolio_hero":
    case "portfolio_clients":
    case "portfolio_about_intro":
    case "portfolio_selected_work":
    case "portfolio_services":
    case "portfolio_band":
    case "portfolio_reviews":
    case "portfolio_cta":
    case "portfolio_about_page":
    case "portfolio_skills":
    case "portfolio_experience":
    case "portfolio_services_page":
    case "portfolio_process":
    case "portfolio_faq":
    case "portfolio_work_page":
    case "portfolio_project_page":
    case "portfolio_contact_page":
      return true;
    default:
      return false;
  }
}
