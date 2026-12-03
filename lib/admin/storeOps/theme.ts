import type { SupabaseClient } from "@supabase/supabase-js";
import { getThemeByCode } from "../../themes/registry";
import { sanitizeStoredConfig, validateThemeConfig } from "../../themes/validateThemeConfig";
import type { ThemeConfigData } from "../../themes/types";
import { logStoreAction } from "../logStoreAction";

export async function setStoreThemeFields(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    assignments: Record<string, string>;
    dryRun: boolean;
    actorId: string;
    actorLabel: string;
  }
) {
  const { storeId, assignments, dryRun, actorId, actorLabel } = opts;

  const { data: existing } = await admin
    .from("store_theme_configs")
    .select("*")
    .eq("store_id", storeId)
    .maybeSingle();

  const themeCode = existing?.theme_code || "core";
  const themeDef = getThemeByCode(themeCode);
  if (!themeDef) {
    throw new Error(`Unknown theme: ${themeCode}`);
  }

  const stored = existing?.theme_settings as ThemeConfigData | null;
  const sanitized = stored
    ? sanitizeStoredConfig(themeDef, {
        tokens: stored.tokens,
        sections: stored.sections,
      })
    : { tokens: {}, sections: {} };

  const nextTokens: Record<string, unknown> = { ...sanitized.tokens };
  const nextSections: Record<string, Record<string, unknown>> = JSON.parse(
    JSON.stringify(sanitized.sections || {})
  );

  for (const [keyPath, rawVal] of Object.entries(assignments)) {
    if (keyPath.startsWith("tokens.")) {
      const tokenKey = keyPath.slice("tokens.".length);
      const coerced: unknown =
        rawVal === "true" ? true : rawVal === "false" ? false : rawVal;
      nextTokens[tokenKey] = coerced;
    } else if (keyPath.startsWith("sections.")) {
      const rest = keyPath.slice("sections.".length);
      const dotIdx = rest.indexOf(".");
      if (dotIdx === -1) {
        throw new Error(`Invalid section path: ${keyPath} (expected sections.<id>.<field>)`);
      }
      const sectionId = rest.slice(0, dotIdx);
      const fieldKey = rest.slice(dotIdx + 1);
      const sectionSchema = (themeDef.editableSections || []).find((s) => s.id === sectionId);
      const fieldSchema = (sectionSchema?.fields || []).find((f) => f.key === fieldKey);
      const coerced: unknown =
        rawVal === "true"
          ? true
          : rawVal === "false"
          ? false
          : fieldSchema?.type === "number" && /^-?\d+(\.\d+)?$/.test(rawVal)
          ? Number(rawVal)
          : rawVal;
      if (!nextSections[sectionId]) nextSections[sectionId] = {};
      nextSections[sectionId][fieldKey] = coerced;
    } else {
      throw new Error(`Unsupported key path: ${keyPath} (use tokens.<k> or sections.<id>.<k>)`);
    }
  }

  const validation = validateThemeConfig(themeDef, {
    tokens: nextTokens,
    sections: nextSections,
  });

  if (!validation.valid) {
    throw new Error(
      `Validation failed: ${validation.errors.map((e) => `${e.path}: ${e.message}`).join("; ")}`
    );
  }

  const configPayload: ThemeConfigData = {
    themeCode: themeDef.code,
    version: themeDef.version,
    tokens: validation.sanitized.tokens,
    sections: validation.sanitized.sections,
  };

  if (!dryRun) {
    if (existing) {
      const { error } = await admin
        .from("store_theme_configs")
        .update({
          theme_code: themeDef.code,
          theme_settings: configPayload,
          updated_at: new Date().toISOString(),
        })
        .eq("store_id", storeId);
      if (error) throw error;
    } else {
      const { error } = await admin.from("store_theme_configs").insert({
        store_id: storeId,
        theme_code: themeDef.code,
        theme_settings: configPayload,
        homepage_layout: [],
      });
      if (error) throw error;
    }

    await logStoreAction(admin, {
      store_id: storeId,
      action: "cli_theme_set",
      details: {
        actor: actorLabel,
        theme_code: themeDef.code,
        before: existing?.theme_settings ?? null,
        after: configPayload,
      },
      performed_by: actorId,
    });
  }

  return {
    themeCode: themeDef.code,
    before: sanitized,
    after: validation.sanitized,
  };
}
