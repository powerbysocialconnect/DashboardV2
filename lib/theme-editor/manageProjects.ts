/** Parts of the Groundwork website that show the owner's projects (Dashboard > Projects). */
const PROJECT_SECTIONS = new Set(["selected_work", "work_page", "project_page"]);

export const MANAGE_PROJECTS_HREF = "/dashboard/projects";
export const MANAGE_PROJECTS_HINT =
  "Your projects come from Dashboard > Projects. Add, edit, hide or reorder them there.";
/** Sent on the window when the owner opens the projects tab, so the editor refreshes the preview when they come back. */
export const PROJECTS_OPENED_EVENT = "pixeo:projects-opened";

export function sectionShowsProjects(themeCode: string, sectionId: string): boolean {
  return themeCode === "groundwork" && PROJECT_SECTIONS.has(sectionId);
}
