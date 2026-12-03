import { NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { DomainServiceError } from "./service";

export async function requireMerchantStore(requestedStoreId?: string | null) {
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    throw new DomainServiceError("Unauthorized", 401, "UNAUTHORIZED");
  }

  const admin = createAdminClient();

  if (requestedStoreId) {
    const { data: store } = await admin
      .from("stores")
      .select("id, owner_id, name, subdomain, public_status")
      .eq("id", requestedStoreId)
      .single();

    if (!store) throw new DomainServiceError("Store not found", 404, "STORE_NOT_FOUND");
    if (store.owner_id !== user.id) {
      const { data: profile } = await admin
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .maybeSingle();
      if (!profile?.is_admin) {
        throw new DomainServiceError("Forbidden", 403, "FORBIDDEN");
      }
    }
    return { user, store };
  }

  const { data: store } = await admin
    .from("stores")
    .select("id, owner_id, name, subdomain, public_status")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!store) {
    throw new DomainServiceError("Store not found", 404, "STORE_NOT_FOUND");
  }

  return { user, store };
}

export async function requireDomainOwnership(domainId: string) {
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    throw new DomainServiceError("Unauthorized", 401, "UNAUTHORIZED");
  }

  const admin = createAdminClient();
  const { data: domainRow } = await admin
    .from("store_domains")
    .select("id, store_id")
    .eq("id", domainId)
    .single();

  if (!domainRow) {
    throw new DomainServiceError("Domain not found", 404, "NOT_FOUND");
  }

  const { data: store } = await admin
    .from("stores")
    .select("id, owner_id")
    .eq("id", domainRow.store_id)
    .single();

  if (!store || store.owner_id !== user.id) {
    const { data: profile } = await admin
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();
    if (!profile?.is_admin) {
      throw new DomainServiceError("Forbidden", 403, "FORBIDDEN");
    }
  }

  return { user, domainRow };
}

export async function requireAdminUser() {
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    throw new DomainServiceError("Unauthorized", 401, "UNAUTHORIZED");
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_admin) {
    throw new DomainServiceError("Forbidden", 403, "FORBIDDEN");
  }

  return { user };
}

export function domainErrorResponse(err: unknown) {
  if (err instanceof DomainServiceError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  const message = err instanceof Error ? err.message : "Unexpected domain error";
  return NextResponse.json({ error: message, code: "INTERNAL_ERROR" }, { status: 500 });
}
