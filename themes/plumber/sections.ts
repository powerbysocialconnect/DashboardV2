export function isPlumberSection(type: string | undefined): boolean {
  switch (type) {
    case "plumber_hero":
    case "plumber_trust":
    case "plumber_services":
    case "plumber_services_page":
    case "plumber_service_detail":
    case "plumber_why_us":
    case "plumber_projects":
    case "plumber_work_page":
    case "plumber_about_page":
    case "plumber_contact_page":
    case "plumber_blog_page":
    case "plumber_blog_post_page":
    case "plumber_process":
    case "plumber_faq":
    case "plumber_reviews_quote":
    case "local_service_latest_posts":
      return true;
    default:
      return false;
  }
}
