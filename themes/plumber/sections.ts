export function isPlumberSection(type: string | undefined): boolean {
  switch (type) {
    case "plumber_hero":
    case "plumber_trust":
    case "plumber_services":
    case "plumber_why_us":
    case "plumber_projects":
    case "local_service_latest_posts":
      return true;
    default:
      return false;
  }
}
