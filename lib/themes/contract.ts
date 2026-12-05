/**
 * Theme package contract checks.
 *
 * Pure and dependency-free so tests can exercise it directly. The CLI in
 * `scripts/theme-contract.ts` supplies the definition data and renderer source.
 */

export interface ThemeContractField {
  key: string;
  type?: string;
  itemFields?: ThemeContractField[];
}

export interface ThemeContractSection {
  id: string;
  type: string;
  fields: ThemeContractField[];
  /** Source text for the renderer(s) that display this section. */
  source: string;
  /** False when no renderer handles this section type. */
  rendered: boolean;
  /** Header is rendered globally, so its fields are intentionally skipped. */
  skipFieldCheck?: boolean;
}

export interface ThemeContractInput {
  code: string;
  sections: ThemeContractSection[];
  brandingSpec?: { hero?: unknown } | null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mentions(source: string, key: string): boolean {
  // Require an actual property read such as `settings.heading`, `item.icon`, or
  // `section["heading"]` rather than a coincidental mention in a comment/string.
  const property = `\\.\\s*${escapeRegExp(key)}\\b`;
  const bracket = `\\[\\s*["'\`]${escapeRegExp(key)}["'\`]\\s*\\]`;
  return new RegExp(`(?:${property}|${bracket})`).test(source);
}

function flattenFields(
  fields: ThemeContractField[],
  out: ThemeContractField[] = []
): ThemeContractField[] {
  for (const field of fields) {
    out.push(field);
    if (Array.isArray(field.itemFields) && field.itemFields.length > 0) {
      flattenFields(field.itemFields, out);
    }
  }
  return out;
}

function hasHeroBranding(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const hero = value as Record<string, unknown>;
  return (
    typeof hero.recommendedSize === "string" &&
    hero.recommendedSize.length > 0 &&
    typeof hero.aspectRatio === "string" &&
    hero.aspectRatio.length > 0
  );
}

export function validateThemeContract(theme: ThemeContractInput): string[] {
  const issues: string[] = [];
  const heroSection = theme.sections.find((section) => section.type === "hero");
  const heroBranding = theme.brandingSpec?.hero;

  if (heroSection && !hasHeroBranding(heroBranding)) {
    issues.push(
      `${theme.code}: declares a hero section but brandingSpec.hero is missing or lacks recommendedSize/aspectRatio`
    );
  }
  if (!heroSection && heroBranding) {
    issues.push(
      `${theme.code}: brandingSpec.hero is set but no hero section is declared`
    );
  }

  for (const section of theme.sections) {
    if (!section.rendered) {
      issues.push(
        `${theme.code}: section type "${section.type}" is declared but no renderer handles it`
      );
      continue;
    }
    if (section.skipFieldCheck) continue;

    for (const field of flattenFields(section.fields)) {
      if (!mentions(section.source, field.key)) {
        issues.push(
          `${theme.code}: ${section.type} field "${field.key}" is declared but its renderer never reads it`
        );
      }
    }
  }

  return issues;
}
