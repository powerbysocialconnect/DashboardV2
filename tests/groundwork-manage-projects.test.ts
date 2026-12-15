import test from "node:test";
import assert from "node:assert/strict";
import theme from "@/themes/groundwork/definition";
import { defaultContent } from "@/themes/groundwork/content";
import { homeProjectCount, homeProjects } from "@/themes/groundwork/projects";
import {
  MANAGE_PROJECTS_HINT,
  MANAGE_PROJECTS_HREF,
  sectionShowsProjects,
} from "@/lib/theme-editor/manageProjects";

const list = (n: number) => Array.from({ length: n }, (_, i) => ({ slug: `p${i + 1}` }));

test("Selected work has a 'How many to show' setting with 4, 8 and All, default 4", () => {
  const section = theme.editableSections.find((s: any) => s.id === "selected_work");
  const field = section?.fields?.find((f: any) => f.key === "limit");
  assert.ok(field, "limit field exists");
  assert.equal(field.label, "How many to show");
  assert.equal(field.type, "select");
  assert.equal(field.defaultValue, "4");
  assert.deepEqual(field.options?.map((o: any) => o.value), ["4", "8", "all"]);
  assert.equal((defaultContent() as any).selected_work.limit, "4");
});

test("the website shows that many visible projects, in the saved order", () => {
  assert.deepEqual(homeProjects(list(10), "4").map((p) => p.slug), ["p1", "p2", "p3", "p4"]);
  assert.equal(homeProjects(list(10), "8").length, 8);
  assert.equal(homeProjects(list(10), "all").length, 10);
  assert.equal(homeProjects(list(2), "8").length, 2);
  assert.equal(homeProjects(list(10), undefined).length, 4);
  assert.equal(homeProjects(list(10), "banana").length, 4);
  assert.equal(homeProjectCount("ALL"), Infinity);
});

test("the Manage projects button points at Dashboard > Projects on the project parts only", () => {
  assert.equal(MANAGE_PROJECTS_HREF, "/dashboard/projects");
  assert.equal(
    MANAGE_PROJECTS_HINT,
    "Your projects come from Dashboard > Projects. Add, edit, hide or reorder them there."
  );
  assert.equal(sectionShowsProjects("groundwork", "selected_work"), true);
  assert.equal(sectionShowsProjects("groundwork", "work_page"), true);
  assert.equal(sectionShowsProjects("groundwork", "hero"), false);
  assert.equal(sectionShowsProjects("motion", "selected_work"), false);
});
