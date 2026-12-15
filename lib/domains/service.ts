import { createAdminClient } from "@/lib/supabase/server";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import {
  addProjectDomain,
  getDomainConfig,
  getProjectDomain,
  removeProjectDomain,
  verifyProjectDomain,
  type VercelVerificationChallenge,
} from "@/lib/vercel/domains";
import { DomainValidationError, normaliseDomain } from "./normalise";
import { DOMAIN_APEX_TARGET, DOMAIN_CNAME_TARGET, type DnsRecordHint } from "./records";

export type { DnsRecordHint } from "./records";

export { DomainValidationError, normaliseDomain };

export class DomainServiceError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = "DOMAIN_ERROR") {
    super(message);
    this.name = "DomainServiceError";
    this.status = status;
    this.code = code;
  }
}

export function buildDnsRecords(
  domain: string,
  isBareApex: boolean,
  vercelVerification?: VercelVerificationChallenge[] | null
): DnsRecordHint[] {
  const records: DnsRecordHint[] = [];

  if (isBareApex) {
    records.push({
      type: "A",
      host: "@",
      value: DOMAIN_APEX_TARGET,
      note: "Points your bare domain to PixeoCommerce so it redirects to www.",
    });
  } else {
    const label = domain.split(".")[0] || "www";
    records.push({
      type: "CNAME",
      host: label,
      value: DOMAIN_CNAME_TARGET,
      note: label === "www" ? "Main storefront address." : "Subdomain CNAME target.",
    });
  }

  if (Array.isArray(vercelVerification)) {
    for (const v of vercelVerification) {
      records.push({
        type: v.type || "TXT",
        host: v.domain,
        value: v.value,
        note: v.reason || "Vercel domain ownership verification.",
      });
    }
  }

  return records;
}

async function recordDomainAction(
  storeId: string,
  actionType: string,
  actionDetails: Record<string, unknown>,
  actorId: string
) {
  const admin = createAdminClient();
  const { error } = await admin.from("store_admin_actions").insert({
    store_id: storeId,
    admin_user_id: actorId,
    action_type: actionType,
    action_details: actionDetails,
  });
  if (error) {
    console.warn(`[domains] Failed to log ${actionType}:`, error.message);
  }
}

async function enforceRateLimit(storeId: string, actionType: "domain.connect" | "domain.check") {
  const admin = createAdminClient();
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const { count } = await admin
    .from("store_admin_actions")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId)
    .eq("action_type", actionType)
    .gte("created_at", oneHourAgo);

  if ((count ?? 0) >= 10) {
    throw new DomainServiceError(
      "Too many domain requests. Please wait before trying again (max 10 per hour).",
      429,
      "RATE_LIMITED"
    );
  }
}

async function notifyOwnerDomainLive(storeId: string, domain: string) {
  const admin = createAdminClient();
  try {
    await admin.from("project_notes").insert({
      store_id: storeId,
      sender_role: "admin",
      sender_name: "PixeoCommerce",
      body: `Your custom domain https://${domain} is now verified with SSL and set as your primary storefront address.`,
      is_read: false,
      is_urgent: false,
    });
  } catch (err) {
    console.warn("[domains] Failed to send live notification:", err);
  }
}

async function checkTlsReachable(host: string): Promise<boolean> {
  try {
    const res = await fetch(`https://${host}`, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    return res.status > 0;
  } catch {
    return false;
  }
}

export async function listStoreDomains(storeId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("store_domains")
    .select("*")
    .eq("store_id", storeId)
    .neq("verification_status", "removed")
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true });

  if (error) throw new DomainServiceError(error.message, 500, "DATABASE_ERROR");
  return data || [];
}

export async function connectDomain(
  storeId: string,
  input: string,
  actorId: string,
  via: "self" | "concierge" | "admin",
  options?: { skipPlanCheckReason?: string; skipRateLimit?: boolean }
) {
  const admin = createAdminClient();

  if (!options?.skipPlanCheckReason) {
    const entitlements = await getStoreEntitlements(admin, storeId);
    if (!entitlements.customDomainAllowed) {
      throw new DomainServiceError(
        "Custom domains are included from the Starter plan (GBP 10/mo) and up.",
        403,
        "PLAN_UPGRADE_REQUIRED"
      );
    }
  }

  if (!options?.skipRateLimit && via !== "admin") {
    await enforceRateLimit(storeId, "domain.connect");
  }

  let parsed;
  try {
    parsed = normaliseDomain(input);
  } catch (err: any) {
    throw new DomainServiceError(
      err?.message || "Invalid domain name.",
      400,
      err?.code || "INVALID_DOMAIN"
    );
  }

  const hostsToCheck = parsed.bareHost
    ? [parsed.primaryHost, parsed.bareHost]
    : [parsed.primaryHost];

  const { data: conflicts } = await admin
    .from("store_domains")
    .select("id, store_id, domain")
    .in("domain", hostsToCheck)
    .neq("store_id", storeId);

  if (conflicts && conflicts.length > 0) {
    throw new DomainServiceError(
      `The domain ${conflicts[0].domain} is already connected to another store.`,
      409,
      "DOMAIN_IN_USE"
    );
  }

  const createdRows: any[] = [];

  for (const host of hostsToCheck) {
    const isBare = host === parsed.bareHost;
    let vercelVerification: VercelVerificationChallenge[] | null = null;
    let lastError: string | null = null;

    try {
      const vercelRes = await addProjectDomain(
        host,
        isBare ? { redirect: parsed.primaryHost, redirectStatusCode: 308 } : undefined
      );
      vercelVerification = vercelRes.verification ?? null;
    } catch (err: any) {
      const msg = err?.message || "Could not register domain with Vercel.";
      lastError = msg;
      if (via !== "concierge") {
        throw new DomainServiceError(msg, err?.status || 502, err?.code || "VERCEL_ERROR");
      }
    }

    const dnsRecords = buildDnsRecords(host, isBare, vercelVerification);

    const { data: existingOwn } = await admin
      .from("store_domains")
      .select("id")
      .eq("store_id", storeId)
      .eq("domain", host)
      .maybeSingle();

    const payload = {
      store_id: storeId,
      domain: host,
      is_primary: false,
      verification_status: "pending",
      ssl_status: "pending",
      requested_via: via,
      vercel_verification: vercelVerification,
      dns_records: dnsRecords,
      redirect_target: isBare ? parsed.primaryHost : null,
      last_error: lastError,
      updated_at: new Date().toISOString(),
    };

    if (existingOwn) {
      const { data: updated, error: updateErr } = await admin
        .from("store_domains")
        .update(payload)
        .eq("id", existingOwn.id)
        .select("*")
        .single();
      if (updateErr) throw new DomainServiceError(updateErr.message, 500, "DATABASE_ERROR");
      createdRows.push(updated);
    } else {
      const { data: inserted, error: insertErr } = await admin
        .from("store_domains")
        .insert(payload)
        .select("*")
        .single();
      if (insertErr) throw new DomainServiceError(insertErr.message, 500, "DATABASE_ERROR");
      createdRows.push(inserted);
    }
  }

  await recordDomainAction(
    storeId,
    "domain.connect",
    {
      what: `Domain: Connected ${parsed.primaryHost}`,
      primaryHost: parsed.primaryHost,
      bareHost: parsed.bareHost,
      via,
      skipPlanCheckReason: options?.skipPlanCheckReason ?? null,
    },
    actorId
  );

  return createdRows;
}

export async function checkDomain(
  domainId: string,
  actorId: string,
  options?: { skipRateLimit?: boolean }
) {
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("store_domains")
    .select("*")
    .eq("id", domainId)
    .single();

  if (error || !row) {
    throw new DomainServiceError("Domain record not found.", 404, "NOT_FOUND");
  }

  if (!options?.skipRateLimit && actorId !== "cron") {
    if (row.last_checked_at) {
      const elapsedMs = Date.now() - new Date(row.last_checked_at).getTime();
      const cooldownMs = 30_000;
      if (elapsedMs >= 0 && elapsedMs < cooldownMs) {
        const waitSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
        throw new DomainServiceError(
          `Please wait ${waitSeconds}s before checking ${row.domain} again.`,
          429,
          "RATE_LIMITED"
        );
      }
    }
    await enforceRateLimit(row.store_id, "domain.check");
  }

  let vercelDomain;
  try {
    vercelDomain = await getProjectDomain(row.domain);
    if (!vercelDomain.verified && vercelDomain.verification?.length) {
      vercelDomain = await verifyProjectDomain(row.domain);
    }
  } catch (err: any) {
    const errMsg = err?.message || "Failed to check domain on Vercel.";
    await admin
      .from("store_domains")
      .update({
        last_checked_at: new Date().toISOString(),
        last_error: errMsg,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);
    throw new DomainServiceError(errMsg, err?.status || 502, err?.code || "VERCEL_ERROR");
  }

  let misconfigured = false;
  try {
    const config = await getDomainConfig(row.domain);
    misconfigured = Boolean(config.misconfigured);
  } catch {
    misconfigured = !vercelDomain.verified;
  }

  let verification_status: "pending" | "verifying" | "verified" | "failed" = "pending";
  if (vercelDomain.verified && !misconfigured) {
    verification_status = "verified";
  } else if (vercelDomain.verified || vercelDomain.verification?.length) {
    verification_status = "verifying";
  }

  let ssl_status: "pending" | "active" | "failed" = "pending";
  if (verification_status === "verified") {
    ssl_status = (await checkTlsReachable(row.domain)) ? "active" : "pending";
  }

  const isBare = Boolean(row.redirect_target);
  const dnsRecords = buildDnsRecords(row.domain, isBare, vercelDomain.verification ?? null);
  const now = new Date().toISOString();

  const { data: updated, error: updateErr } = await admin
    .from("store_domains")
    .update({
      verification_status,
      ssl_status,
      vercel_verification: vercelDomain.verification ?? null,
      dns_records: dnsRecords,
      last_checked_at: now,
      verified_at: verification_status === "verified" ? row.verified_at || now : null,
      last_error: misconfigured ? "DNS records are not yet pointing to PixeoCommerce." : null,
      updated_at: now,
    })
    .eq("id", row.id)
    .select("*")
    .single();

  if (updateErr) throw new DomainServiceError(updateErr.message, 500, "DATABASE_ERROR");

  // Auto-promote the main (non-redirect) host when verified + SSL active and store has no primary
  if (!isBare && verification_status === "verified" && ssl_status === "active" && !updated.is_primary) {
    const { data: existingPrimary } = await admin
      .from("store_domains")
      .select("id")
      .eq("store_id", row.store_id)
      .eq("is_primary", true)
      .maybeSingle();

    if (!existingPrimary) {
      await admin
        .from("store_domains")
        .update({ is_primary: true, updated_at: now })
        .eq("id", updated.id);
      updated.is_primary = true;
      await notifyOwnerDomainLive(row.store_id, updated.domain);
    }
  }

  if (actorId !== "cron") {
    await recordDomainAction(
      row.store_id,
      "domain.check",
      {
        domain: row.domain,
        verification_status,
        ssl_status,
        misconfigured,
      },
      actorId
    );
  }

  return updated;
}

export async function setPrimaryDomain(domainId: string, actorId: string) {
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("store_domains")
    .select("*")
    .eq("id", domainId)
    .single();

  if (error || !row) {
    throw new DomainServiceError("Domain not found.", 404, "NOT_FOUND");
  }

  if (row.redirect_target) {
    throw new DomainServiceError(
      "Bare redirect domains cannot be set as the primary storefront address.",
      400,
      "INVALID_PRIMARY"
    );
  }

  if (row.verification_status !== "verified" || row.ssl_status !== "active") {
    throw new DomainServiceError(
      "Domain must be verified with active SSL before it can be set as primary.",
      400,
      "NOT_VERIFIED"
    );
  }

  const now = new Date().toISOString();
  await admin
    .from("store_domains")
    .update({ is_primary: false, updated_at: now })
    .eq("store_id", row.store_id)
    .eq("is_primary", true);

  const { data: updated, error: updateErr } = await admin
    .from("store_domains")
    .update({ is_primary: true, updated_at: now })
    .eq("id", domainId)
    .select("*")
    .single();

  if (updateErr) throw new DomainServiceError(updateErr.message, 500, "DATABASE_ERROR");

  await recordDomainAction(
    row.store_id,
    "domain.set_primary",
    { what: `Domain: Made ${row.domain} the main address`, domain: row.domain },
    actorId
  );

  return updated;
}

export async function removeDomain(domainId: string, actorId: string) {
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("store_domains")
    .select("*")
    .eq("id", domainId)
    .single();

  if (error || !row) {
    throw new DomainServiceError("Domain not found.", 404, "NOT_FOUND");
  }

  // Also remove any paired bare-domain redirect row pointing to this primary host
  const { data: pairedRows } = await admin
    .from("store_domains")
    .select("id, domain")
    .eq("store_id", row.store_id)
    .eq("redirect_target", row.domain);

  const toRemove = [row, ...(pairedRows || [])];

  for (const item of toRemove) {
    try {
      await removeProjectDomain(item.domain);
    } catch (err) {
      console.warn(`[domains] Vercel remove failed for ${item.domain}:`, err);
    }

    await admin.from("store_domains").delete().eq("id", item.id);
  }

  await recordDomainAction(
    row.store_id,
    "domain.remove",
    { what: `Domain: Removed ${row.domain}`, removed: toRemove.map((r) => r.domain) },
    actorId
  );

  return { removed: toRemove.map((r) => r.domain) };
}
