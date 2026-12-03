import React from "react";
import { notFound } from "next/navigation";
import { getThemeByCode } from "@/lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { mapTokensToLegacyThemeSettings } from "@/components/themes/shared/tokens";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { buildThemeFixture } from "@/tests/themes/fixture";
import { ThemePreviewClient } from "./ThemePreviewClient";

export const dynamic = "force-dynamic";

async function canAccessPreview(): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") return true;
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();
    return profile?.is_admin === true;
  } catch {
    return false;
  }
}

function decodeBase64Json(raw?: string): Record<string, unknown> {
  if (!raw) return {};
  try {
    const json = Buffer.from(raw, "base64").toString("utf8");
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export default async function ThemePreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const allowed = await canAccessPreview();
  if (!allowed) notFound();

  const { code } = await params;
  const sp = await searchParams;
  const themeDef = getThemeByCode(code);
  if (!themeDef) notFound();

  const productCount = sp.products !== undefined ? Number(sp.products) : 12;
  const categoryCount = sp.categories !== undefined ? Number(sp.categories) : 4;
  const currency = typeof sp.currency === "string" && sp.currency ? sp.currency : "GBP";
  const showLogo = sp.logo === "1";
  const page = typeof sp.page === "string" && sp.page ? sp.page : "home";

  const tokenOverrides = decodeBase64Json(typeof sp.tokens === "string" ? sp.tokens : undefined);
  const sectionOverrides = decodeBase64Json(
    typeof sp.sections === "string" ? sp.sections : undefined
  );

  const resolved = mergeThemeConfigWithDefaults(themeDef, {
    tokens: tokenOverrides,
    sections: sectionOverrides as any,
  });

  const settings = {
    ...mapTokensToLegacyThemeSettings(resolved.tokens),
    ...tokenOverrides,
  };

  const sections = themeDef.editableSections.map((def) => ({
    id: def.id,
    type: def.type,
    ...(resolved.sections[def.id] || {}),
  }));

  const fixture = buildThemeFixture({
    productCount: Number.isFinite(productCount) ? productCount : 12,
    categoryCount: Number.isFinite(categoryCount) ? categoryCount : 4,
    currency,
    showLogo,
  });

  return (
    <ThemePreviewClient
      themeCode={themeDef.code}
      page={page}
      fixture={fixture}
      settings={settings}
      sections={sections}
    />
  );
}
