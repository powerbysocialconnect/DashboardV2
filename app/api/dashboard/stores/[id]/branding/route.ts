import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { defaultThemeCodeForPlan, getPlan } from "@/lib/billing/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { isSafeAssetUrl } from "@/lib/safeAssetUrl";
import {
  extractRawSiteContent,
  sanitizeSitePageContent,
} from "@/lib/themes/siteStarterLayout";
import { getThemeByCode } from "@/lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig, validateThemeConfig } from "@/lib/themes/validateThemeConfig";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { noteNonOwnerSave } from "@/lib/admin/editStoreServer";
import {
  SOCIAL_PLATFORMS,
  normaliseSocialUrl,
  type SocialPlatform,
} from "@/lib/social/links";
import {
  buildMerchantSectionValues,
  getMerchantEditableSections,
  sanitizeAndValidateSectionUpdates,
  themeHasFooter,
  themeHasHero,
} from "@/lib/themes/merchantBrandingSchema";
import type { ThemeConfigData } from "@/lib/themes/types";

async function assertStoreAccess(storeId: string) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return { error: "Unauthorized", status: 401 } as const;

  const admin = createAdminClient();
  const [{ data: store }, { data: profile }] = await Promise.all([
    admin
      .from("stores")
      .select("id, name, subdomain, owner_id, logo_url, social_links, current_plan_name, branding, contact_email")
      .eq("id", storeId)
      .maybeSingle(),
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!store) return { error: "Store not found", status: 404 } as const;
  if (store.owner_id !== user.id && !profile?.is_admin) {
    return { error: "Forbidden", status: 403 } as const;
  }

  return { user, admin, store } as const;
}

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storeId } = await props.params;
    const access = await assertStoreAccess(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { admin, store } = access;
    const [{ data: themeConfig }, { data: pages }] = await Promise.all([
      admin
        .from("store_theme_configs")
        .select("*")
        .eq("store_id", storeId)
        .maybeSingle(),
      admin
        .from("store_pages")
        .select("title, slug")
        .eq("store_id", storeId)
        .eq("is_published", true)
        .order("nav_order", { ascending: true }),
    ]);

    const themeCode = themeConfig?.theme_code || defaultThemeCodeForPlan(store.current_plan_name);
    const themeDef = getThemeByCode(themeCode) || getThemeByCode("core");
    if (!themeDef) {
      return NextResponse.json({ error: "Theme definition missing" }, { status: 500 });
    }

    const stored = themeConfig?.theme_settings as ThemeConfigData | null;
    const sanitized = stored
      ? sanitizeStoredConfig(themeDef, {
          tokens: stored.tokens,
          sections: stored.sections,
        })
      : null;
    const resolved = mergeThemeConfigWithDefaults(themeDef, sanitized);

    const storedSocial =
      store.social_links && typeof store.social_links === "object"
        ? (store.social_links as Record<string, unknown>)
        : {};
    const socialLinks = Object.fromEntries(
      SOCIAL_PLATFORMS.map((platform) => {
        const direct = typeof storedSocial[platform] === "string" ? storedSocial[platform] : "";
        if (!direct && platform === "x" && typeof storedSocial.twitter === "string") {
          return [platform, storedSocial.twitter];
        }
        return [platform, direct];
      })
    ) as Record<SocialPlatform, string>;

    const editableSections = getMerchantEditableSections(themeDef);
    const sections = buildMerchantSectionValues(
      editableSections,
      resolved.sections as Record<string, Record<string, unknown>>
    );
    const hasHero = themeHasHero(themeDef);
    const hasFooter = themeHasFooter(themeDef);

    return NextResponse.json({
      storeId: store.id,
      subdomain: store.subdomain,
      themeCode: themeDef.code,
      isSiteMode: isSiteModeStore(store as Record<string, unknown>),
      siteContent: sanitizeSitePageContent(
        extractRawSiteContent(themeConfig?.theme_settings),
        store as Record<string, unknown>
      ),
      customLayout: Array.isArray(themeConfig?.homepage_layout) ? themeConfig.homepage_layout : [],
      brandingSpec: themeDef.brandingSpec || null,
      logoUrl: store.logo_url || "",
      socialLinks,
      hasHero,
      hasFooter,
      editableSections,
      sections,
      colors: {
        background: resolved.tokens.background || "#FFFFFF",
        surface: resolved.tokens.surface || resolved.tokens.background || "#FFFFFF",
        text: resolved.tokens.text || "#000000",
        accent: resolved.tokens.accent || "#000000",
        accentText: resolved.tokens.accentText || "#FFFFFF",
      },
      hero: hasHero
        ? {
            desktopImage: (resolved.sections.hero?.desktopImage as string) || "",
            mobileImage: (resolved.sections.hero?.mobileImage as string) || "",
          }
        : null,
      announcementBar: {
        enabled: resolved.sections.announcement_bar?.enabled !== false,
        text: String(
          resolved.sections.announcement_bar?.text ??
            resolved.sections.announcement_bar?.title ??
            ""
        ),
        linkLabel: String(
          resolved.sections.announcement_bar?.linkLabel ??
            resolved.sections.announcement_bar?.ctaLabel ??
            ""
        ),
        linkUrl: String(
          resolved.sections.announcement_bar?.linkUrl ??
            resolved.sections.announcement_bar?.ctaUrl ??
            ""
        ),
      },
      pages: (pages || []).map((p: any) => ({
        title: String(p.title || ""),
        slug: String(p.slug || ""),
      })),
    });
  } catch (err: any) {
    console.error("[dashboard/branding GET]", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load branding" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storeId } = await props.params;
    const access = await assertStoreAccess(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { user, admin, store } = access;
    const body = await request.json();

    // Strict allow-list: ONLY logoUrl, hero images/focalPoint, and colors
    const logoUrl = typeof body.logoUrl === "string" ? body.logoUrl.trim() : undefined;
    if (logoUrl && !isSafeAssetUrl(logoUrl)) {
      return NextResponse.json({ error: "Invalid logoUrl" }, { status: 400 });
    }
    const rawColors = (body.colors && typeof body.colors === "object" ? body.colors : {}) as Record<
      string,
      unknown
    >;
    const rawHero = (body.hero && typeof body.hero === "object" ? body.hero : {}) as Record<
      string,
      unknown
    >;
    for (const heroKey of ["desktopImage", "mobileImage"] as const) {
      const v = rawHero[heroKey];
      if (typeof v === "string" && v.trim() && !isSafeAssetUrl(v.trim())) {
        return NextResponse.json({ error: `Invalid ${heroKey} URL` }, { status: 400 });
      }
    }

    const rawAnnouncement = (
      body.announcementBar && typeof body.announcementBar === "object"
        ? body.announcementBar
        : null
    ) as Record<string, unknown> | null;
    if (rawAnnouncement && typeof rawAnnouncement.linkUrl === "string") {
      const linkTrimmed = rawAnnouncement.linkUrl.trim();
      if (linkTrimmed && !isSafeAssetUrl(linkTrimmed)) {
        return NextResponse.json({ error: "Invalid announcement linkUrl" }, { status: 400 });
      }
    }

    const hasSocialField =
      Object.hasOwn(body, "socialLinks") || Object.hasOwn(body, "social_links");
    const prevSocialLinks: Record<string, string> =
      store.social_links && typeof store.social_links === "object"
        ? { ...(store.social_links as Record<string, string>) }
        : {};
    let nextSocialLinks: Record<string, string> | undefined;

    if (hasSocialField) {
      const rawSocial = body.socialLinks ?? body.social_links;
      if (!rawSocial || typeof rawSocial !== "object" || Array.isArray(rawSocial)) {
        return NextResponse.json({ error: "Invalid socialLinks payload" }, { status: 400 });
      }
      const socialRec = rawSocial as Record<string, unknown>;
      nextSocialLinks = { ...prevSocialLinks };
      for (const platform of SOCIAL_PLATFORMS) {
        if (!Object.hasOwn(socialRec, platform)) continue;
        const rawVal = socialRec[platform];
        if (rawVal !== null && rawVal !== undefined && typeof rawVal !== "string") {
          return NextResponse.json({ error: `Invalid ${platform} link` }, { status: 400 });
        }
        const normalised = normaliseSocialUrl(platform, typeof rawVal === "string" ? rawVal : "");
        if (!normalised.ok) {
          return NextResponse.json({ error: normalised.error }, { status: 400 });
        }
        if (normalised.url === "") {
          delete nextSocialLinks[platform];
        } else {
          nextSocialLinks[platform] = normalised.url;
        }
        if (platform === "x") {
          delete nextSocialLinks.twitter;
        }
      }
    }

    const { data: themeConfig } = await admin
      .from("store_theme_configs")
      .select("*")
      .eq("store_id", storeId)
      .maybeSingle();

    const themeCode = themeConfig?.theme_code || defaultThemeCodeForPlan(store.current_plan_name);
    const themeDef = getThemeByCode(themeCode) || getThemeByCode("core");
    if (!themeDef) {
      return NextResponse.json({ error: "Theme definition missing" }, { status: 500 });
    }

    const stored = themeConfig?.theme_settings as ThemeConfigData | null;
    const existingSanitized = stored
      ? sanitizeStoredConfig(themeDef, {
          tokens: stored.tokens,
          sections: stored.sections,
        })
      : { tokens: {}, sections: {} };

    const nextTokens: Record<string, unknown> = { ...existingSanitized.tokens };
    for (const key of ["background", "surface", "text", "accent", "accentText"] as const) {
      if (typeof rawColors[key] === "string" && rawColors[key]) {
        nextTokens[key] = rawColors[key];
      }
    }
    // A preset sends these only when it defines them; an empty value clears the saved
    // colour so the theme default returns (a preset switch must not keep the last preset's colours).
    for (const key of ["muted", "motion_stripBg", "motion_stripText"] as const) {
      if (typeof rawColors[key] !== "string") continue;
      if (rawColors[key]) nextTokens[key] = rawColors[key];
      else delete nextTokens[key];
    }

    const hasHero = themeHasHero(themeDef);
    if (body.hero && typeof body.hero === "object" && Object.keys(rawHero).length > 0 && !hasHero) {
      return NextResponse.json(
        { error: "Hero section is not supported by the active theme" },
        { status: 400 }
      );
    }

    let nextSections = { ...existingSanitized.sections };
    if (Object.hasOwn(body, "sections")) {
      if (!body.sections || typeof body.sections !== "object" || Array.isArray(body.sections)) {
        return NextResponse.json({ error: "Invalid sections payload" }, { status: 400 });
      }
      const sectionResult = sanitizeAndValidateSectionUpdates(
        themeDef,
        nextSections,
        body.sections as Record<string, unknown>
      );
      if (!sectionResult.ok) {
        return NextResponse.json({ error: sectionResult.error }, { status: 400 });
      }
      nextSections = sectionResult.sections;
    }

    const prevHero = nextSections.hero || {};
    if (hasHero && body.hero && typeof body.hero === "object") {
      nextSections.hero = {
        ...prevHero,
        ...(typeof rawHero.desktopImage === "string" ? { desktopImage: rawHero.desktopImage.trim() } : {}),
        ...(typeof rawHero.mobileImage === "string" ? { mobileImage: rawHero.mobileImage.trim() } : {}),
        ...(typeof rawHero.desktopImage === "string" && rawHero.desktopImage.trim() ? { enabled: true } : {}),
      };
    }

    const prevAnnouncement = nextSections.announcement_bar || {};
    if (rawAnnouncement) {
      const stripHtml = (s: string) => s.replace(/<[^>]*>/g, "").trim();
      const nextText =
        typeof rawAnnouncement.text === "string"
          ? stripHtml(rawAnnouncement.text).slice(0, 120)
          : String(prevAnnouncement.text ?? prevAnnouncement.title ?? "");
      const nextLinkLabel =
        typeof rawAnnouncement.linkLabel === "string"
          ? stripHtml(rawAnnouncement.linkLabel).slice(0, 30)
          : String(prevAnnouncement.linkLabel ?? prevAnnouncement.ctaLabel ?? "");
      const nextLinkUrl =
        typeof rawAnnouncement.linkUrl === "string"
          ? rawAnnouncement.linkUrl.trim()
          : String(prevAnnouncement.linkUrl ?? prevAnnouncement.ctaUrl ?? "");

      nextSections.announcement_bar = {
        ...prevAnnouncement,
        ...(typeof rawAnnouncement.enabled === "boolean"
          ? { enabled: rawAnnouncement.enabled }
          : {}),
        text: nextText,
        linkLabel: nextLinkLabel,
        linkUrl: nextLinkUrl,
      };
    }

    const validation = validateThemeConfig(themeDef, {
      tokens: nextTokens,
      sections: nextSections,
    });

    if (!validation.valid) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.errors },
        { status: 422 }
      );
    }

    const existingSiteContent = extractRawSiteContent(themeConfig?.theme_settings);
    const incomingSiteContent =
      body.siteContent && typeof body.siteContent === "object" && !Array.isArray(body.siteContent)
        ? (body.siteContent as Record<string, unknown>)
        : body.sections &&
          typeof body.sections === "object" &&
          !Array.isArray(body.sections) &&
          (body.sections as Record<string, unknown>).site_content &&
          typeof (body.sections as Record<string, unknown>).site_content === "object"
        ? ((body.sections as Record<string, unknown>).site_content as Record<string, unknown>)
        : null;

    const configPayload: ThemeConfigData & { siteContent?: Record<string, unknown> } = {
      themeCode: themeDef.code,
      version: themeDef.version,
      tokens: validation.sanitized.tokens,
      sections: validation.sanitized.sections,
    };

    const nextSiteContentRaw = incomingSiteContent ?? existingSiteContent;
    if (nextSiteContentRaw) {
      const sanitizedSiteContent = sanitizeSitePageContent(
        nextSiteContentRaw,
        store as Record<string, unknown>
      );
      configPayload.siteContent = sanitizedSiteContent as unknown as Record<string, unknown>;
      (configPayload.sections as Record<string, unknown>).site_content =
        sanitizedSiteContent as unknown as Record<string, unknown>;
    }

    if (logoUrl !== undefined || nextSocialLinks !== undefined) {
      const storeUpdate: Record<string, unknown> = {};
      if (logoUrl !== undefined) storeUpdate.logo_url = logoUrl || null;
      if (nextSocialLinks !== undefined) storeUpdate.social_links = nextSocialLinks;
      const { error: storeErr } = await admin
        .from("stores")
        .update(storeUpdate)
        .eq("id", storeId);
      if (storeErr) throw storeErr;
    }

    const hasCustomLayout = Object.hasOwn(body, "customLayout");
    if (hasCustomLayout) {
      const plan = getPlan((store as any).current_plan_name);
      if (!plan.features.sectionEditing) {
        return NextResponse.json(
          { error: "Section editing requires Basic Site or higher.", requiresUpgrade: true },
          { status: 403 }
        );
      }
      if (!Array.isArray(body.customLayout)) {
        return NextResponse.json({ error: "Invalid customLayout payload" }, { status: 400 });
      }
    }

    if (themeConfig) {
      const updatePatch: Record<string, unknown> = {
        theme_settings: configPayload,
        updated_at: new Date().toISOString(),
      };
      if (hasCustomLayout) {
        updatePatch.homepage_layout = body.customLayout;
      }
      const { error } = await admin
        .from("store_theme_configs")
        .update(updatePatch)
        .eq("store_id", storeId);
      if (error) throw error;
    } else {
      const { error } = await admin.from("store_theme_configs").insert({
        store_id: storeId,
        theme_code: themeDef.code,
        theme_settings: configPayload,
        homepage_layout: hasCustomLayout ? body.customLayout : [],
      });
      if (error) throw error;
    }

    await logStoreAction(admin, {
      store_id: storeId,
      action: "merchant_branding_updated",
      details: {
        theme_code: themeDef.code,
        before: {
          logoUrl: store.logo_url || null,
          socialLinks: prevSocialLinks,
          hero: prevHero,
          announcementBar: prevAnnouncement,
          colors: existingSanitized.tokens,
        },
        after: {
          logoUrl: logoUrl !== undefined ? logoUrl || null : store.logo_url || null,
          socialLinks: nextSocialLinks !== undefined ? nextSocialLinks : prevSocialLinks,
          hero: validation.sanitized.sections.hero,
          announcementBar: validation.sanitized.sections.announcement_bar,
          colors: rawColors,
        },
      },
      performed_by: user.id,
    });

    if (store.subdomain) {
      revalidatePath(`/store/${store.subdomain}`);
    }

    await noteNonOwnerSave({ userId: user.id, store, area: "Branding", detail: "Saved logo, images or colours", admin });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[dashboard/branding PUT]", err);
    return NextResponse.json(
      { error: err?.message || "Failed to save branding" },
      { status: 500 }
    );
  }
}
