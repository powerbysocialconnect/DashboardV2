import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { validateStallSlug } from "@/lib/stalls/slug";
import { parseBusinessContact } from "@/lib/stalls/businessContact";
import { parseSellerPair } from "@/lib/stalls/sellerKind";
import { parseStallPlanParam } from "@/lib/stalls/plans";
import { canUseTheme, STALL_THEME_CODES } from "@/lib/billing/plans";
import { newStallThemeError } from "@/lib/stalls/newStallTheme";
import { sendStallWelcomeEmail } from "@/lib/stalls/emailTriggers";
import { parseStallCountry } from "@/lib/stalls/places/countries";
import { currencyForCountry } from "@/lib/stalls/currencies";
import { seedThemeDemoContent } from "@/lib/themes/seedDemoContent";

/** Free stalls one person can open. Stops one account from holding many links. */
const MAX_STALLS_PER_OWNER = 3;

/**
 * GET /api/dashboard/stalls
 * Returns the signed-in owner's current stall count and the existing per-account limit
 * so stall setup can explain the limit up front without inventing a second rule.
 */
export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  const admin = createAdminClient();
  const [{ data: profile }, { count: ownStalls, error: countError }] = await Promise.all([
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
    admin
      .from("stores")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("lane", "stall")
      .neq("public_status", "trashed"),
  ]);
  if (countError) {
    return NextResponse.json({ error: "We could not check your stalls. Please try again." }, { status: 500 });
  }

  const isAdmin = profile?.is_admin === true;
  const count = ownStalls ?? 0;
  return NextResponse.json({
    count,
    limit: MAX_STALLS_PER_OWNER,
    canCreate: isAdmin || count < MAX_STALLS_PER_OWNER,
    isAdmin,
  });
}

/**
 * POST /api/dashboard/stalls
 * Creates a new Stall site on the existing `stores` table (lane = 'stall').
 * Sellers always start on Stall Basic: paid plans come from billing. Only an admin may pick one here.
 */
export async function POST(request: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const name = String(body?.name || "").trim().slice(0, 80);
  const slugCheck = validateStallSlug(String(body?.slug || name));
  const rawSellerType = body?.sellerType === undefined ? "private" : body?.sellerType;
  const rawTraderKind = body?.traderKind === undefined ? null : body?.traderKind;
  const sellerPair = parseSellerPair(rawSellerType, rawTraderKind);
  if (!sellerPair.ok) {
    return NextResponse.json({ error: sellerPair.error }, { status: 400 });
  }
  const { seller_type: sellerType, trader_kind: traderKind } = sellerPair;
  const askedTheme =
    typeof body?.themeCode === "string" && STALL_THEME_CODES.has(body.themeCode)
      ? body.themeCode
      : "replay-rack";
  const wantedPlan = parseStallPlanParam(typeof body?.plan === "string" ? body.plan : null) ?? "basic";

  if (name.length < 2) {
    return NextResponse.json({ error: "Enter a name for your stall." }, { status: 400 });
  }
  if (!slugCheck.valid) {
    return NextResponse.json({ error: slugCheck.error }, { status: 400 });
  }
  const country = parseStallCountry(body?.country);
  if (!country) {
    return NextResponse.json({ error: "Choose the country your stall is in." }, { status: 400 });
  }

  let businessContact = null;
  if (sellerType === "trader") {
    const contact = parseBusinessContact(body?.businessContact, traderKind);
    if (!contact.ok) return NextResponse.json({ error: contact.error }, { status: 400 });
    businessContact = contact.contact;
  }

  const admin = createAdminClient();
  const [{ data: profile }, { count: ownStalls, error: countError }] = await Promise.all([
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
    admin
      .from("stores")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("lane", "stall")
      .neq("public_status", "trashed"),
  ]);
  const isAdmin = profile?.is_admin === true;
  if (countError) {
    return NextResponse.json({ error: "We could not check your stalls. Please try again." }, { status: 500 });
  }
  if (!isAdmin && (ownStalls ?? 0) >= MAX_STALLS_PER_OWNER) {
    return NextResponse.json(
      { error: `You can have up to ${MAX_STALLS_PER_OWNER} stalls on one account.` },
      { status: 403 }
    );
  }
  // Same rule as the theme shop: a new stall owns nothing, so only free themes. An admin may pick any.
  if (!isAdmin) {
    const themeError = await newStallThemeError(admin, askedTheme);
    if (themeError) return NextResponse.json({ error: themeError, code: "THEME_NOT_OWNED" }, { status: 403 });
  }
  const planName = isAdmin ? `stall-${wantedPlan}` : "stall-basic";

  // A theme the new stall's plan does not include is never saved; the stall opens on the free default.
  const themeCode = isAdmin || canUseTheme(planName, askedTheme) ? askedTheme : "replay-rack";

  const { data: existing } = await admin
    .from("stores")
    .select("id")
    .eq("subdomain", slugCheck.slug)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ error: "That stall link is already taken." }, { status: 409 });
  }

  const { data: store, error } = await admin
    .from("stores")
    .insert({
      owner_id: user.id,
      name,
      subdomain: slugCheck.slug,
      lane: "stall",
      current_plan_name: planName,
      plan_source: "signup",
      seller_type: sellerType,
      trader_kind: traderKind,
      business_contact: businessContact,
      stall_open: true,
      stall_location: String(body?.location || "").trim().slice(0, 80) || null,
      stall_bio: String(body?.bio || "").trim().slice(0, 400) || null,
      branding: { kind: "stall" },
      country,
      // Same rule as shipping setup: the country sets the currency (GBP unless US or EU).
      currency: currencyForCountry(country),
      status: "active",
      public_status: "active",
    })
    .select("id, name, subdomain, lane, current_plan_name, seller_type, trader_kind")
    .single();

  if (error?.code === "23505") {
    return NextResponse.json({ error: "That stall link is already taken." }, { status: 409 });
  }
  if (error || !store) {
    console.error("[stalls] create failed", error?.code);
    return NextResponse.json({ error: "We could not create your stall. Please try again." }, { status: 500 });
  }

  // The theme's own defaults fill every section, so a new stall looks like the demo.
  const { error: themeError } = await admin.from("store_theme_configs").upsert(
    {
      store_id: store.id,
      theme_code: themeCode,
      theme_settings: { themeCode, version: 1, tokens: {}, sections: {} },
      homepage_layout: [],
    },
    { onConflict: "store_id" }
  );
  if (themeError) {
    // A stall without a theme cannot open, so take it back and let the seller try again.
    console.error("[stalls] theme setup failed", themeError.code);
    await admin.from("stores").delete().eq("id", store.id).eq("owner_id", user.id);
    return NextResponse.json({ error: "We could not create your stall. Please try again." }, { status: 500 });
  }

  // Seed editable, non-buyable demo items matching the chosen stall theme (exempts la-famous-boutique).
  await seedThemeDemoContent(admin, store.id, themeCode, { mode: "create" }).catch((err) => {
    console.error("[stalls] demo content seed failed", err);
  });

  await sendStallWelcomeEmail(admin, {
    storeId: store.id,
    stallName: store.name,
    subdomain: store.subdomain,
    ownerId: user.id,
    fallbackEmail: user.email,
  });

  return NextResponse.json(
    {
      store,
      url: `${store.subdomain}.pixeocommerce.com`,
      wantedPlan,
      startedOnBasic: wantedPlan !== "basic" && planName === "stall-basic",
    },
    { status: 201 }
  );
}
