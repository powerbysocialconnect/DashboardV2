# Portfolio projects (website plans)

Owners add projects under Dashboard > Online Store > Projects (website plans only). Each project has a title, web address, category, cover photo, subtitle, rich text ("The project"), 1 to 8 gallery photos, an order and a shown/hidden switch. A project can only be shown when it has a cover and at least one gallery photo.

## For theme authors
- Loaders (`lib/portfolio/loadProjects.ts`, pass the storefront request client): `loadProjects`, `loadProject` (adds sanitised `bodyHtml` and `gallery`), `pickHomeProjects(all, 4)`, `nextProject(all, id)` (wraps), `projectCategories(all)` for the chips, `loadContactNeed` for the contact question.
- Hidden projects are always filtered out in the loader, because password-unlocked storefronts read with the service role (which skips row level security).
- Routes: `/work` (list) and `/work/<project>` (project plus next project). An owner page with the slug `work` replaces the list; the shell still gets `projects`, and a theme with no Work view gets the default grid under that page.
- Register a theme's own views in `components/portfolio/themeViews.ts` (`THEME_PORTFOLIO_VIEWS`, keyed by theme code). The shell passes `projects` to the theme Layout.
- The header menu gets a Work link automatically when a website has visible projects and the owner's menu has no Work link of its own (`lib/portfolio/workMenu.ts`).
- Entry websites (3 pages) get no project pages: `/work/<slug>` is a 404 there (`lib/portfolio/plan.ts`). Work shows pictures only.

## Contact form question
Owner sets a question and up to 12 choices (Dashboard > Messages). `GET /api/storefront/contact?storeId=` returns them for public sites and for password sites the visitor unlocked. `POST` accepts an optional `need` that must match one of the choices; it is stored in `contact_messages.need_option` and shown in the messages view.

## Database
`sql/migrations/20261217_portfolio_projects.sql` (+ `.checks.sql`): `store_projects`, `store_contact_settings`, `contact_messages.need_option`. Applied to the test database only. Going live needs founder approval and the supabase-live-migration-safety process.
