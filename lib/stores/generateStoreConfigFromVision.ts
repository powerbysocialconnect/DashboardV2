import type { SupabaseClient } from "@supabase/supabase-js";
import { seedThemeDemoContent } from "@/lib/themes/seedDemoContent";
import type {
  VisionForm,
  ThemeSettings,
  HomepageSection,
  ThemeCode,
} from "@/types/database";
import { generateStorefrontPassword, hashStorefrontPassword } from "@/lib/storefront/access";
import { sealGeneratedPassword } from "@/lib/storefront/passwordSecret";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import {
  generateUniqueSubdomain,
  sanitizeSubdomain,
  validateSubdomain,
  isSubdomainTaken,
} from "@/lib/stores/subdomain";
import { requireBuildSite } from "@/lib/stores/visionTarget";

function inferThemeCode(brandStyle: string | null): ThemeCode {
  if (!brandStyle) return "starter";
  const style = brandStyle.toLowerCase();
  if (style.includes("pro") || style.includes("premium") || style.includes("professional")) {
    return "pro";
  }
  if (style.includes("modern") || style.includes("professional") || style.includes("bold")) {
    return "premium";
  }
  return "starter";
}

function buildThemeSettings(vision: VisionForm): ThemeSettings {
  return {
    primaryColor: "#111111",
    accentColor: "#D4AF37",
    backgroundColor: "#FFFFFF",
    headingFont: "Inter",
    bodyFont: "Inter",
    buttonStyle: "rounded",
    logoAlignment: "left",
  };
}

function buildHomepageLayout(vision: VisionForm): HomepageSection[] {
  const sections: HomepageSection[] = [];

  sections.push({
    type: "hero",
    variant: "centered",
    title: vision.brand_name || "Welcome",
    subtitle: vision.business_description || "Discover our products",
    ctaLabel: "Shop Now",
    ctaUrl: "/products",
  });

  sections.push({
    type: "featured_products",
    title: "Featured Products",
    limit: 8,
  });

  if (vision.business_description) {
    sections.push({
      type: "image_with_text",
      title: "Our Story",
      body: vision.business_description,
      imageUrl: vision.logo_url || "",
    });
  }

  sections.push({
    type: "newsletter",
    title: "Stay Updated",
    subtitle: `Subscribe to ${vision.brand_name || "our"} newsletter`,
  });

  return sections;
}

export async function generateStoreConfigFromVision(
  supabase: SupabaseClient,
  visionFormId: string,
  adminUserId: string,
  /** The site the admin confirmed. Must belong to the form's owner. */
  targetStoreId?: string | null
): Promise<{ storeId: string; themeConfigId: string; assignedTo: string | null }> {
  const { data: vision, error: visionError } = await supabase
    .from("vision_forms")
    .select("*")
    .eq("id", visionFormId)
    .single();

  if (visionError || !vision) {
    throw new Error("Vision form not found");
  }

  if (!vision.user_id) throw new Error("Vision form has no owner");

  let storeId: string;
  let accessMode: string | null;

  // An upgrade or partial retry must build on the owner's existing site, and on the right one.
  const { data: ownSites, error: lookupError } = await supabase.from("stores")
    .select("id, subdomain, public_status, access_mode, current_plan_name, branding")
    .eq("owner_id", vision.user_id);
  if (lookupError) throw new Error("Could not check the owner's existing sites");
  const existingStore = requireBuildSite(vision, ownSites ?? [], targetStoreId);

  if (existingStore) {
    storeId = existingStore.id;
    accessMode = existingStore.access_mode;
    await supabase
      .from("stores")
      .update({
        name: vision.brand_name,
        status: "building",
        logo_url: vision.logo_url,
      })
      .eq("id", storeId)
      .eq("owner_id", vision.user_id);
  } else {
    // Generate a unique, validated subdomain from the vision form data
    let subdomain: string;

    if (vision.subdomain) {
      const sanitized = sanitizeSubdomain(vision.subdomain);
      const error = validateSubdomain(sanitized);
      if (error) {
        // Supplied subdomain is invalid — auto-generate instead
        subdomain = await generateUniqueSubdomain(supabase, vision.brand_name || "store");
      } else {
        const taken = await isSubdomainTaken(supabase, sanitized);
        subdomain = taken
          ? await generateUniqueSubdomain(supabase, vision.brand_name || "store")
          : sanitized;
      }
    } else {
      subdomain = await generateUniqueSubdomain(
        supabase,
        vision.brand_name || "store"
      );
    }

    const { data: newStore, error: createError } = await supabase
      .from("stores")
      .insert({
        owner_id: vision.user_id,
        name: vision.brand_name,
        subdomain,
        access_mode: "password",
        storefront_password_version: 1,
        storefront_password_set_at: new Date().toISOString(),
        storefront_page: { headline: "Coming soon" },
        status: "building",
        logo_url: vision.logo_url,
      })
      .select("id")
      .single();

    if (createError || !newStore) {
      throw new Error("Failed to create store");
    }
    storeId = newStore.id;
    accessMode = "password";
  }

  if (accessMode === "password") {
    const { data: secret, error: lookupError } = await supabase.from("store_access_secrets")
      .select("store_id")
      .eq("store_id", storeId)
      .maybeSingle();
    if (lookupError) throw new Error("Could not check the storefront password");

    if (!secret) {
      const password = generateStorefrontPassword();
      const verifier = await hashStorefrontPassword(password);
      const passwordHash = sealGeneratedPassword(verifier, password, storeId, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "");
      const { error } = await supabase.from("store_access_secrets").upsert(
        { store_id: storeId, password_hash: passwordHash },
        { onConflict: "store_id", ignoreDuplicates: true },
      );
      if (error) throw new Error("The store is locked, but its password could not be set. Retry generation.");
    }
  }

  // Create or update theme config
  const themeCode = inferThemeCode(vision.brand_style);
  const themeSettings = buildThemeSettings(vision);
  const homepageLayout = buildHomepageLayout(vision);

  const { data: existingConfig } = await supabase
    .from("store_theme_configs")
    .select("id")
    .eq("store_id", storeId)
    .single();

  let themeConfigId: string;

  if (existingConfig) {
    await supabase
      .from("store_theme_configs")
      .update({
        theme_code: themeCode,
        theme_settings: themeSettings,
        homepage_layout: homepageLayout,
      })
      .eq("id", existingConfig.id);
    themeConfigId = existingConfig.id;
  } else {
    const { data: newConfig, error: configError } = await supabase
      .from("store_theme_configs")
      .insert({
        store_id: storeId,
        theme_code: themeCode,
        theme_settings: themeSettings,
        homepage_layout: homepageLayout,
      })
      .select("id")
      .single();

    if (configError || !newConfig) {
      throw new Error("Failed to create theme config");
    }
    themeConfigId = newConfig.id;

    // Seed full editable, non-buyable demo content on newly provisioned stores only (never existing stores).
    await seedThemeDemoContent(supabase, storeId, themeCode, { mode: "create" }).catch((err) => {
      console.error("[vision-store] demo content seed failed", err);
    });
  }

  // Update vision form status and remember the site it was built on
  const { error: formError } = await supabase
    .from("vision_forms")
    .update({ status: "building", store_id: storeId })
    .eq("id", visionFormId);
  if (formError) throw new Error("The setup was generated, but the vision form could not be updated. Retry generation.");

  // Create provisioning job
  await supabase.from("store_provisioning_jobs").insert({
    store_id: storeId,
    job_type: "generate_from_vision",
    status: "completed",
    payload: { vision_form_id: visionFormId },
    result: { theme_config_id: themeConfigId },
  });

  await logStoreAction(supabase, {
    store_id: storeId,
    action: "store_config_generated_from_vision",
    details: { vision_form_id: visionFormId, theme_code: themeCode },
    performed_by: adminUserId,
  });

  return { storeId, themeConfigId, assignedTo: vision.assigned_to ?? null };
}
