/**
 * The website-theme starter kit: how `npm run theme:new -- <code> --website` turns the Portfolio
 * theme (the reference website theme) into a new website theme that already passes every
 * website rule in theme:contract. Pure string work, no imports, so the script and the tests
 * both use it.
 *
 * What the new theme gets with no extra wiring:
 * - starter pages Home, About, Services, Work, Contact: created published, shown in the menu;
 * - website wording only (no shop pages, no shop tabs, no "store" words);
 * - the editor page tabs, sample words and photos in every section;
 * - main and second button colours (buttonLooks) read through buttonColourProps;
 * - its own /work and /work/<project> look, live-site wording rules and a plan tier entry.
 */

/** The theme every new website theme starts from. */
export const WEBSITE_TEMPLATE_CODE = "groundwork";

export interface WebsiteThemeNames {
  /** Folder and theme code, such as "studio-north". */
  code: string;
  /** Shown in the theme picker, such as "Studio North". */
  name: string;
  /** For component and type names, such as "StudioNorth". */
  pascal: string;
  /** For constants, such as "STUDIO_NORTH". */
  upper: string;
  /** Prefix for the theme's own section types, such as "studio_north". */
  snake: string;
}

export const THEME_CODE_PATTERN = /^[a-z](?:[a-z0-9]|-[a-z0-9])*$/;

export function websiteThemeNames(code: string, name?: string): WebsiteThemeNames {
  if (!THEME_CODE_PATTERN.test(code)) throw new Error(`Bad theme code "${code}"`);
  if (code === WEBSITE_TEMPLATE_CODE) throw new Error(`"${code}" is the template itself`);
  const parts = code.split("-");
  const pascal = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");
  return {
    code,
    name: name?.trim() || parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" "),
    pascal,
    upper: parts.join("_").toUpperCase(),
    snake: parts.join("_"),
  };
}

/** Files in the template folder the kit leaves behind (Portfolio's own tests stay with Portfolio). */
export function isTemplateFileCopied(file: string): boolean {
  return !/\.test\.tsx?$/.test(file);
}

/** File names follow the renamed code (usePortfolio.tsx becomes useStudioNorth.tsx). */
export function templateFileName(name: string, n: WebsiteThemeNames): string {
  return name.replace(/^usePortfolio\b/, `use${n.pascal}`);
}

/**
 * Rewrites one template source file for the new theme. Only the theme's own names change:
 * shared code (`@/lib/portfolio/...`, `@/components/portfolio/...`, which is only the code name
 * for the projects feature) and the word "portfolio" in sample text stay as they are.
 */
export function rewriteWebsiteThemeSource(text: string, n: WebsiteThemeNames, file = ""): string {
  const t = WEBSITE_TEMPLATE_CODE;
  let out = text
    .replace(new RegExp(`@/themes/${t}/`, "g"), `@/themes/${n.code}/`)
    .replace(new RegExp(`(["'\`(])/themes/${t}(?=[/"'\`)])`, "g"), `$1/themes/${n.code}`)
    .replace(new RegExp(`data-pc-theme="${t}"`, "g"), `data-pc-theme="${n.code}"`)
    .replace(new RegExp(`\\b${t}_(?=[a-z$])`, "g"), `${n.snake}_`)
    .replace(/\bPORTFOLIO_/g, `${n.upper}_`)
    .replace(/\busePortfolio\b/g, `use${n.pascal}`)
    .replace(/\bisPortfolio(?=[A-Z])/g, `is${n.pascal}`)
    .replace(/\bPortfolio(?=[A-Z])/g, n.pascal);
  if (/(^|[\\/])definition\.ts$/.test(file)) {
    out = out
      .replace(/(\n\s*code:\s*)"groundwork"/, `$1"${n.code}"`)
      .replace(/(\n\s*name:\s*)"Groundwork"/, `$1"${n.name}"`)
      .replace(/(\n\s*description:\s*)"[^"\n]*"/, `$1"${n.name}: a website theme for people who sell their skills, not products."`);
  }
  if (/(^|[\\/])README\.md$/.test(file)) out = websiteThemeReadme(n);
  return out;
}

/** Adds `line` after `anchor`; works on files with CRLF or LF line ends and keeps the file's own. */
function insertAfter(src: string, anchor: RegExp, line: string, what: string): string {
  const eol = src.includes("\r\n") ? "\r\n" : "\n";
  const lf = src.replace(/\r\n/g, "\n");
  const m = anchor.exec(lf);
  if (!m) throw new Error(`Could not find where to add ${what}`);
  const at = m.index + m[0].length;
  return (lf.slice(0, at) + line + lf.slice(at)).replace(/\n/g, eol);
}

/** components/portfolio/themeViews.ts: the theme's own /work and /work/<project> look. */
export function wireThemeViews(src: string, n: WebsiteThemeNames): string {
  if (src.includes(`@/themes/${n.code}/views`)) return src;
  let out = insertAfter(
    src,
    /import [^\n]+ from "@\/themes\/groundwork\/views";\n/,
    `import ${n.pascal}ProjectView, { ${n.pascal}WorkView } from "@/themes/${n.code}/views";\n`,
    "the views import"
  );
  out = insertAfter(
    out,
    /\n\s*groundwork: \{ Project: PortfolioProjectView, Work: PortfolioWorkView \},\n/,
    `  "${n.code}": { Project: ${n.pascal}ProjectView, Work: ${n.pascal}WorkView },\n`,
    "the views entry"
  );
  return out;
}

/** lib/themes/liveHonestWords.ts: what an untouched live site shows instead of demo words. */
export function wireLiveRules(src: string, n: WebsiteThemeNames): string {
  if (src.includes(`@/themes/${n.code}/liveRules`)) return src;
  let out = insertAfter(
    src,
    /import \{ PORTFOLIO_LIVE_RULES \} from "@\/themes\/groundwork\/liveRules";\n/,
    `import { ${n.upper}_LIVE_RULES } from "@/themes/${n.code}/liveRules";\n`,
    "the live rules import"
  );
  out = insertAfter(
    out,
    /\n\s*groundwork: PORTFOLIO_LIVE_RULES,\n/,
    `  "${n.code}": ${n.upper}_LIVE_RULES,\n`,
    "the live rules entry"
  );
  return out;
}

/** lib/billing/plans.ts: every theme folder needs a plan tier (0 = every plan). */
export function wireThemeTier(src: string, n: WebsiteThemeNames): string {
  if (new RegExp(`\\n\\s*"?${n.code}"?:\\s*[012],`).test(src)) return src;
  return insertAfter(src, /\n\s*groundwork: 0,\n/, `  "${n.code}": 0,\n`, "the plan tier");
}

export function websiteThemeReadme(n: WebsiteThemeNames): string {
  return `# ${n.name} website theme (\`${n.code}\`)

Made with \`npm run theme:new -- ${n.code} --website\` from the Groundwork website theme.
Read Shared/PixeoCommerce/NEW_WEBSITE_THEME.md before you change it.

- **It is a website, not a store:** say "website", "website owner" and "visitors". No shop pages,
  no cart, no checkout. \`npm run theme:contract\` fails on shop words and shop pages.
- **Pages:** Home, About, Services, Work, Contact. They are created published and in the menu
  (\`starterPages\`, \`publishStarterPages\`, \`editorPages\`, header \`nav*\` fields). Add a page in
  all four places, or remove it from all four.
- **Look:** change \`theme.css\` (scoped by \`data-pc-theme="${n.code}"\`), the colour and font tokens in
  \`definition.ts\`, and the page components. Keep buttons on \`buttonColourProps\`.
- **Photos:** replace the files in \`public/themes/${n.code}/\`. Each must be at least 1200px on its
  long side. Make a new \`preview.png\` with \`npm run theme:previews\`.
- **Sample words:** every section needs demo words in \`definition.ts\`; \`liveRules.ts\` says what an
  untouched live site shows instead (only brand names fall back to the website name).
- **Checks:** \`npm run theme:registry\`, \`npm run theme:check\`, then with \`npm run dev\` running,
  \`npm run theme:layout -- --theme ${n.code}\`.
`;
}
