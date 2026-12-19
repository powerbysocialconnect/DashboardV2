import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { currencyForCountry } from "@/lib/stalls/currencies";
import { isStallStore } from "@/lib/stalls/plans";
import {
  getCountryCarriers,
  getLaunchCountries,
  parseStallShippingConfig,
  readStallShippingConfig,
  type ShippingCapOverride,
} from "@/lib/stalls/shipping";

async function verifyOwnerOrAdmin(storeId: string) {
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const admin = createAdminClient();
  const { data: store } = await admin
    .from("stores")
    .select("id, owner_id, lane, current_plan_name, country, currency, stall_shipping_config")
    .eq("id", storeId)
    .maybeSingle();

  if (!store) return { error: NextResponse.json({ error: "Stall not found" }, { status: 404 }) };
  if (!isStallStore(store)) return { error: NextResponse.json({ error: "Not a stall" }, { status: 400 }) };
  if (store.owner_id !== user.id) {
    const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    if (!profile?.is_admin) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { admin, store };
}

async function loadCapOverrides(admin: ReturnType<typeof createAdminClient>, countryCode: string) {
  const { data } = await admin
    .from("stall_shipping_cap_overrides")
    .select("country_code, carrier_name, service_name, soft_cap_minor, hard_cap_minor")
    .eq("country_code", countryCode.toUpperCase());

  interface CapOverrideDbRow {
    country_code: string;
    carrier_name: string;
    service_name: string;
    soft_cap_minor: number;
    hard_cap_minor: number;
  }

  return ((data ?? []) as CapOverrideDbRow[]).map(
    (r): ShippingCapOverride => ({
      countryCode: r.country_code,
      carrierName: r.carrier_name,
      serviceName: r.service_name,
      softCapMinor: r.soft_cap_minor,
      hardCapMinor: r.hard_cap_minor,
    })
  );
}

/**
 * GET /api/dashboard/stores/[id]/stall-shipping
 * Returns launch countries, seller's current shipping config, carriers for the selected country, and cap overrides.
 */
export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await verifyOwnerOrAdmin(id);
  if ("error" in auth) return auth.error;
  const { admin, store } = auth;

  const config = readStallShippingConfig(store.stall_shipping_config, store.country || "GB");
  const requestedCountry = req.nextUrl.searchParams.get("country")?.trim().toUpperCase() || config.countryCode;
  const countryCarriers = getCountryCarriers(requestedCountry) ?? getCountryCarriers("GB");
  const overrides = await loadCapOverrides(admin, countryCarriers?.countryCode ?? "GB");

  return NextResponse.json({
    config,
    launchCountries: getLaunchCountries(),
    carriers: countryCarriers,
    capOverrides: overrides,
  });
}

/**
 * PATCH /api/dashboard/stores/[id]/stall-shipping
 * Validates soft/hard caps (blocking above hard cap) and saves seller's domestic shipping services.
 */
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await verifyOwnerOrAdmin(id);
  if ("error" in auth) return auth.error;
  const { admin, store } = auth;

  const raw = await req.json().catch(() => null);
  const countryCode =
    raw && typeof raw === "object" && typeof (raw as Record<string, unknown>).countryCode === "string"
      ? String((raw as Record<string, unknown>).countryCode).trim().toUpperCase()
      : store.country || "GB";

  const overrides = await loadCapOverrides(admin, countryCode);
  const parsed = parseStallShippingConfig(raw, overrides);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { error } = await admin
    .from("stores")
    .update({
      country: parsed.config.countryCode,
      currency: currencyForCountry(parsed.config.countryCode),
      stall_shipping_config: parsed.config,
    })
    .eq("id", store.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, config: parsed.config, warnings: parsed.warnings });
}
