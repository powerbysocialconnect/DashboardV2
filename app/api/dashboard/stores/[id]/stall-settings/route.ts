import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import { stallSiteFor } from "@/lib/stalls/upgraded";
import { validateStallSlug } from "@/lib/stalls/slug";
import { parseBusinessContact } from "@/lib/stalls/businessContact";
import { parseSellerPair } from "@/lib/stalls/sellerKind";
import { COUNTRY_LOCKED_MESSAGE, countryChangeChangesCurrency, stallHasOrders } from "@/lib/stalls/countryLock";
import { parseStallCountry } from "@/lib/stalls/places/countries";
import { currencyForCountry } from "@/lib/stalls/currencies";
import { cleanSavedStallLooks } from "@/lib/stalls/look";
import { sanitizeHex, type StallSocialConfig } from "@/lib/stalls/social";
import {
  doesSetupRequestAllowStyling,
  STALL_SETUP_STYLING_LOCKED_ERROR,
} from "@/lib/stalls/setupService";

/**
 * GET /api/dashboard/stores/[id]/stall-settings
 * Returns stall profile settings, seller type, social config, and admin-enabled social networks.
 */
export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
  if ("error" in access) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const [{ data: store }, { data: networks }] = await Promise.all([
    access.admin
      .from("stores")
      .select(
        "id, name, subdomain, lane, current_plan_name, seller_type, trader_kind, business_contact, stall_open, stall_location, stall_bio, stall_social_config, logo_url, branding, country, stall_upgrade"
      )
      .eq("id", storeId)
      .single(),
    access.admin
      .from("stall_social_networks")
      .select("id, slug, name, svg_markup, url_pattern, enabled, sort_order")
      .eq("enabled", true)
      .order("sort_order", { ascending: true }),
  ]);

  const stall = stallSiteFor(store, access.memberRole);
  if (!stall) {
    return NextResponse.json({ error: "This is not a stall." }, { status: 404 });
  }
  const limits = getStallPlanLimits(stall.current_plan_name);

  const countryLocked = await stallHasOrders(access.admin, storeId);

  return NextResponse.json({
    // A store has no stall open/closed switch, so it always reads as open here.
    store: store?.stall_upgrade ? { ...stall, stall_open: true } : stall,
    countryLocked,
    limits,
    networks: networks ?? [],
  });
}

/**
 * PATCH /api/dashboard/stores/[id]/stall-settings
 * Updates stall profile, Private/Trader seller type, slug, or social icons config.
 * Enforces plan gating server-side (Basic cannot save custom social icon colours).
 */
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  const access = await assertStoreOwnerOrAdmin(storeId, {
    area: "Stall settings",
    detail: "Saved stall settings",
  }, { allowCoOwner: true });
  if ("error" in access) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const body = await request.json().catch(() => ({}));
  const { data: row } = await access.admin
    .from("stores")
    .select("id, owner_id, lane, branding, current_plan_name, subdomain, seller_type, trader_kind, business_contact, stall_shipping_config, country, stall_upgrade")
    .eq("id", storeId)
    .single();

  const current = stallSiteFor(row, access.memberRole);
  if (!current) {
    return NextResponse.json({ error: "This is not a stall." }, { status: 404 });
  }

  const isNonOwner = access.memberRole !== "owner";
  const isSetupAdmin = access.memberRole === "admin";
  if (isNonOwner) {
    const changingSubdomain =
      typeof body.subdomain === "string" && body.subdomain.trim() !== current.subdomain;
    const changingSellerType =
      body.seller_type !== undefined && body.seller_type !== current.seller_type;
    const changingTraderKind =
      body.trader_kind !== undefined && body.trader_kind !== current.trader_kind;
    const changingBusinessContact =
      body.business_contact !== undefined &&
      JSON.stringify(body.business_contact ?? null) !== JSON.stringify(current.business_contact ?? null);
    if (changingSubdomain || changingSellerType || changingTraderKind || changingBusinessContact) {
      return NextResponse.json(
        { error: "Only the stall owner can change the stall link or trader legal details." },
        { status: 403 }
      );
    }
    if (
      isSetupAdmin &&
      (body.saved_looks !== undefined || body.stall_social_config !== undefined) &&
      !doesSetupRequestAllowStyling(access.setupRequest)
    ) {
      return NextResponse.json(
        { error: STALL_SETUP_STYLING_LOCKED_ERROR, code: "STALL_SETUP_STYLING_LOCKED" },
        { status: 403 }
      );
    }
  }

  const limits = getStallPlanLimits(current.current_plan_name);
  const patch: Record<string, unknown> = {};

  if (typeof body.name === "string") {
    const name = body.name.trim().slice(0, 80);
    if (name.length < 2) {
      return NextResponse.json({ error: "Enter a name for your stall." }, { status: 400 });
    }
    patch.name = name;
  }
  if (typeof body.stall_open === "boolean" && !row?.stall_upgrade) {
    patch.stall_open = body.stall_open;
  }
  if (typeof body.stall_location === "string") {
    patch.stall_location = body.stall_location.trim().slice(0, 80) || null;
  }
  if (body.country !== undefined) {
    const country = parseStallCountry(body.country);
    if (!country) {
      return NextResponse.json({ error: "Choose the country your stall is in." }, { status: 400 });
    }
    // After the first order the currency is fixed. Support can still change it (non-owner admin).
    if (
      !isSetupAdmin &&
      countryChangeChangesCurrency(current, country) &&
      (await stallHasOrders(access.admin, storeId))
    ) {
      return NextResponse.json({ error: COUNTRY_LOCKED_MESSAGE }, { status: 409 });
    }
    // Postage, carriers and currency are set on the Shipping page. Once that page has saved a
    // country it wins everywhere, so this field must not quietly disagree with it.
    const configured = (current.stall_shipping_config as { countryCode?: unknown } | null)?.countryCode;
    if (typeof configured === "string" && configured && configured.trim().toUpperCase() !== country) {
      return NextResponse.json(
        { error: "Your postage is set up for another country. Change your country on the Shipping page." },
        { status: 409 }
      );
    }
    patch.country = country;
    patch.currency = currencyForCountry(country);
  }
  if (typeof body.stall_bio === "string") {
    patch.stall_bio = body.stall_bio.trim().slice(0, 400) || null;
  }
  if (!isNonOwner && (body.seller_type !== undefined || body.trader_kind !== undefined)) {
    const nextSellerType = body.seller_type !== undefined ? body.seller_type : current.seller_type;
    const nextTraderKind =
      nextSellerType === "private"
        ? body.trader_kind === undefined
          ? null
          : body.trader_kind
        : body.trader_kind !== undefined
          ? body.trader_kind
          : current.trader_kind;
    const pair = parseSellerPair(nextSellerType, nextTraderKind);
    if (!pair.ok) return NextResponse.json({ error: pair.error }, { status: 400 });
    patch.seller_type = pair.seller_type;
    patch.trader_kind = pair.trader_kind;
    if (pair.seller_type === "private") {
      patch.business_contact = null;
    } else {
      const contact = parseBusinessContact(body.business_contact, pair.trader_kind);
      if (!contact.ok) return NextResponse.json({ error: contact.error }, { status: 400 });
      patch.business_contact = contact.contact;
    }
  }

  if (typeof body.subdomain === "string" && body.subdomain.trim() !== current.subdomain) {
    const slugCheck = validateStallSlug(body.subdomain);
    if (!slugCheck.valid) {
      return NextResponse.json({ error: slugCheck.error }, { status: 400 });
    }
    const { data: conflict } = await access.admin
      .from("stores")
      .select("id")
      .eq("subdomain", slugCheck.slug)
      .neq("id", storeId)
      .maybeSingle();
    if (conflict) {
      return NextResponse.json({ error: "That stall link is already taken." }, { status: 409 });
    }
    patch.subdomain = slugCheck.slug;
  }

  if (body.stall_social_config && typeof body.stall_social_config === "object") {
    const { data: enabledNetworks } = await access.admin
      .from("stall_social_networks")
      .select("slug")
      .eq("enabled", true);
    const allowedSlugs = new Set(
      ((enabledNetworks ?? []) as Array<{ slug: string }>).map((n) => String(n.slug).toLowerCase())
    );

    const raw = body.stall_social_config as Partial<StallSocialConfig>;
    const validShapes = new Set(["circle", "square", "plain", "outline"]);
    const shape =
      typeof raw.shape === "string" && validShapes.has(raw.shape) ? raw.shape : "square";
    if (!(limits.allowedSocialShapes as readonly string[]).includes(shape)) {
      return NextResponse.json({ error: "That icon shape comes with Stall Plus." }, { status: 403 });
    }
    const colourMode = raw.colourMode === "all" ? "all" : "per";
    const items = Array.isArray(raw.items)
      ? raw.items
          .filter((it) => it && typeof it.slug === "string")
          .map((it) => ({
            slug: String(it.slug).toLowerCase().trim(),
            handle: String(it.handle || "").trim().slice(0, 200),
            hidden: Boolean(it.hidden),
            ...(limits.allowSocialIconColours
              ? {
                  bgColor: sanitizeHex(it.bgColor) || undefined,
                  fgColor: sanitizeHex(it.fgColor) || undefined,
                }
              : {}),
          }))
          .filter((it) => allowedSlugs.has(it.slug))
          .slice(0, 20)
      : [];

    patch.stall_social_config = {
      shape,
      colourMode: limits.allowSocialIconColours ? colourMode : "per",
      ...(limits.allowSocialIconColours
        ? {
            allBgColor: sanitizeHex(raw.allBgColor) || undefined,
            allFgColor: sanitizeHex(raw.allFgColor) || undefined,
          }
        : {}),
      items,
    };
  }

  if (body.saved_looks !== undefined) {
    if (!limits.allowFullCustomisation) {
      return NextResponse.json({ error: "Saving your own looks comes with Stall Plus." }, { status: 403 });
    }
    patch.branding = {
      ...((current.branding as Record<string, unknown> | null) ?? {}),
      stallLooks: cleanSavedStallLooks(body.saved_looks),
    };
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No changes provided." }, { status: 400 });
  }

  const { data: updated, error } = await access.admin
    .from("stores")
    .update(patch)
    .eq("id", storeId)
    .select(
      "id, name, subdomain, lane, current_plan_name, seller_type, trader_kind, business_contact, stall_open, stall_location, stall_bio, stall_social_config, country"
    )
    .single();

  if (error?.code === "23505") {
    return NextResponse.json({ error: "That stall link is already taken." }, { status: 409 });
  }
  if (error) {
    console.error("[stall-settings] save failed", error.code);
    return NextResponse.json({ error: "We could not save your settings. Please try again." }, { status: 500 });
  }

  return access.logSaved(NextResponse.json({ store: updated }));
}
