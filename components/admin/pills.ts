// Pastel pill class for a vision-form / project status (styles in app/admin/admin.css).
export function visionStatusPill(status: string): string {
  switch (status) {
    case "new":
      return "pill-new";
    case "assigned":
      return "pill-assigned";
    case "building":
    case "in_progress":
      return "pill-building";
    case "ready_for_review":
    case "review":
      return "pill-review";
    case "launched":
      return "pill-launched";
    case "archived":
      return "pill-disabled";
    default:
      return "pill-draft";
  }
}
