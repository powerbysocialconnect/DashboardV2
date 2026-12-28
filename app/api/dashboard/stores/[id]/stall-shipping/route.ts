import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { COUNTRY_LOCKED_MESSAGE, countryChangeChangesCurrency, stallHasOrders } from "@/lib/stalls/countryLock";
import { currencyForCountry, stallCurrencyOf } from "@/lib/stalls/currencies";
import { isStallStore, readStallUpgrade, stallHasFeature } from "@/lib/stalls/plans";
import { stallScreensStore } from "@/lib/stalls/upgraded";
import {
  getCountryCarriers,
  getLaunchCountries,
  parseStallShippingConfig,
  readStallShippingConfig,
  type ShippingCapOverride,
} from "@/lib/stalls/shipping";

async function loadStallForShipping(
  admin: Extract<Awaited<ReturnType<typeof assertStoreOwnerOrAdmin>>, { admin: unknown }>["admin"],
  storeId: string
) {
  const { data: store } = await admin
    .from("stores")
    .select("id, owner_id, lane, branding, current_plan_name, country, currency, stall_shipping_config, stall_upgrade")
    .eq("id", storeId)
    .maybeSingle();

  if (!store) return { error: NextResponse.json({ error: "Stall not found" }, { status: 404 }) } as const;
  // After an upgrade these settings still set the postage, until the owner saves store rates of their own.
  const upgraded = readStallUpgrade(store);
  if (upgraded && !upgraded.stallPostage) {
    return { error: NextResponse.json({ error: "Delivery is now set in the store settings by the owner." }, { status: 403 }) } as const;
  }
  if (!upgraded && !isStallStore(store)) return { error: NextResponse.json({ error: "Not a stall" }, { status: 400 }) } as const;
  return { store: stallScreensStore(store)! } as const;
}

async function loadCapOverrides(
  admin: Extract<Awaited<ReturnType<typeof assertStoreOwnerOrAdmin>>, { admin: unknown }>["admin"],
  countryCode: string
) {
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
  const access = await assertStoreOwnerOrAdmin(id, undefined, { allowCoOwner: true });
  if ("error" in access) return NextResponse.json({ error: access.error }, { status: access.status });
  const loaded = await loadStallForShipping(access.admin, id);
  if ("error" in loaded) return loaded.error;
  const { store } = loaded;

  const config = readStallShippingConfig(store.stall_shipping_config, store.country || "GB");
  const requestedCountry = req.nextUrl.searchParams.get("country")?.trim().toUpperCase() || config.countryCode;
  const countryCarriers = getCountryCarriers(requestedCountry) ?? getCountryCarriers("GB");
  const overrides = await loadCapOverrides(access.admin, countryCarriers?.countryCode ?? "GB");

  // After the first order the currency is fixed, so only same-currency countries are offered (support can still change it).
  const isNonOwnerAdmin = Boolean(access.isAdmin && store.owner_id && access.user?.id && store.owner_id !== access.user.id);
  const countryLocked = !isNonOwnerAdmin && (await stallHasOrders(access.admin, store.id));
  const lockedCurrency = stallCurrencyOf(store).currency;
  const launchCountries = getLaunchCountries().filter((c) => !countryLocked || c.currency === lockedCurrency);

  return NextResponse.json({
    config,
    countryLocked,
    launchCountries,
    carriers: countryCarriers,
    capOverrides: overrides,
    freePostageRules: stallHasFeature(store.current_plan_name, "freePostageRules"),
  });
}

/**
 * PATCH /api/dashboard/stores/[id]/stall-shipping
 * Validates soft/hard caps (blocking above hard cap) and saves seller's domestic shipping services.
 */
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const access = await assertStoreOwnerOrAdmin(id, { area: "Shipping", detail: "Updated stall shipping" }, { allowCoOwner: true });
  if ("error" in access) return NextResponse.json({ error: access.error }, { status: access.status });
  const loaded = await loadStallForShipping(access.admin, id);
  if ("error" in loaded) return loaded.error;
  const { store } = loaded;

  const raw = await req.json().catch(() => null);
  const countryCode =
    raw && typeof raw === "object" && typeof (raw as Record<string, unknown>).countryCode === "string"
      ? String((raw as Record<string, unknown>).countryCode).trim().toUpperCase()
      : store.country || "GB";

  const overrides = await loadCapOverrides(access.admin, countryCode);
  // Free postage over a spend is a paid extra. On other plans the saved amount stays as it is, whatever was sent.
  const parsed = parseStallShippingConfig(
    stallHasFeature(store.current_plan_name, "freePostageRules")
      ? raw
      : {
          ...(raw && typeof raw === "object" ? raw : {}),
          freeOverMinor: readStallShippingConfig(store.stall_shipping_config, store.country || "GB").freeOverMinor,
        },
    overrides
  );
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  // After the first order the currency is fixed. Support (a non-owner admin) can still change it.
  const isNonOwnerAdmin = Boolean(access.isAdmin && store.owner_id && access.user?.id && store.owner_id !== access.user.id);
  if (
    !isNonOwnerAdmin &&
    countryChangeChangesCurrency(store, parsed.config.countryCode) &&
    (await stallHasOrders(access.admin, store.id))
  ) {
    return NextResponse.json({ error: COUNTRY_LOCKED_MESSAGE }, { status: 409 });
  }

  const { error } = await access.admin
    .from("stores")
    .update({
      country: parsed.config.countryCode,
      currency: currencyForCountry(parsed.config.countryCode),
      stall_shipping_config: parsed.config,
    })
    .eq("id", store.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return access.logSaved(NextResponse.json({ ok: true, config: parsed.config, warnings: parsed.warnings }));
}
