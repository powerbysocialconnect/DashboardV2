# Painter website theme (`painter`)

Made with `npm run theme:new -- painter --website` from the Groundwork website theme.
Read Shared/PixeoCommerce/NEW_WEBSITE_THEME.md before you change it.

- **It is a website, not a store:** say "website", "website owner" and "visitors". No shop pages,
  no cart, no checkout. `npm run theme:contract` fails on shop words and shop pages.
- **Pages:** Home, About, Services, Work, Contact. They are created published and in the menu
  (`starterPages`, `publishStarterPages`, `editorPages`, header `nav*` fields). Add a page in
  all four places, or remove it from all four.
- **Look:** change `theme.css` (scoped by `data-pc-theme="painter"`), the colour and font tokens in
  `definition.ts`, and the page components. Keep buttons on `buttonColourProps`.
- **Photos:** replace the files in `public/themes/painter/`. Each must be at least 1200px on its
  long side. Make a new `preview.png` with `npm run theme:previews`.
- **Sample words:** every section needs demo words in `definition.ts`; `liveRules.ts` says what an
  untouched live site shows instead (only brand names fall back to the website name).
- **Checks:** `npm run theme:registry`, `npm run theme:check`, then with `npm run dev` running,
  `npm run theme:layout -- --theme painter`.
