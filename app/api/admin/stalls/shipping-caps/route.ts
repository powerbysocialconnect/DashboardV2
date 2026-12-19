import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { getLaunchCountries, getCountryCarriers } from "@/lib/stalls/shipping";

async function requireAdmin() {
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!profile?.is_admin) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { admin, user };
}

/**
 * GET /api/admin/stalls/shipping-caps?country=GB
 * Lists default and overridden shipping price caps for a country.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin } = auth;

  const countryCode = (req.nextUrl.searchParams.get("country") || "GB").trim().toUpperCase();
  const country = getCountryCarriers(countryCode);
  const { data: overrides } = await admin
    .from("stall_shipping_cap_overrides")
    .select("*")
    .eq("country_code", countryCode)
    .order("carrier_name", { ascending: true });

  return NextResponse.json({
    countries: getLaunchCountries(),
    country,
    overrides: overrides ?? [],
  });
}

/**
 * PATCH /api/admin/stalls/shipping-caps
 * Upserts an admin soft/hard shipping cap override (minor units).
 */
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  const body = (await req.json().catch(() => ({}))) as {
    countryCode?: string;
    carrierName?: string;
    serviceName?: string;
    softCapMinor?: number;
    hardCapMinor?: number;
  };

  const countryCode = (body.countryCode || "").trim().toUpperCase();
  const carrierName = (body.carrierName || "").trim().slice(0, 80);
  const serviceName = (body.serviceName || "").trim().slice(0, 100);
  const softCapMinor = Math.round(Number(body.softCapMinor ?? -1));
  const hardCapMinor = Math.round(Number(body.hardCapMinor ?? -1));

  if (!countryCode || !carrierName || !serviceName || softCapMinor < 0 || hardCapMinor < softCapMinor) {
    return NextResponse.json(
      { error: "Invalid shipping cap values. Hard cap must be at least the soft cap." },
      { status: 400 }
    );
  }

  const { data, error } = await admin
    .from("stall_shipping_cap_overrides")
    .upsert(
      {
        country_code: countryCode,
        carrier_name: carrierName,
        service_name: serviceName,
        soft_cap_minor: softCapMinor,
        hard_cap_minor: hardCapMinor,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "country_code,carrier_name,service_name" }
    )
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, override: data });
}
