import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addDomainToProject,
  listDomainsForProject,
  listTeamProjects,
  removeDomainFromProject,
  type VercelProjectDomain,
} from "./domains";

export interface SavedHostedDomain {
  name: string;
  redirect?: string | null;
  redirectStatusCode?: 301 | 302 | 307 | 308 | null;
}

export interface HostedWebsiteSummary {
  projectId: string;
  projectName: string;
  framework: string | null;
  updatedAt: number | null;
  customDomains: VercelProjectDomain[];
  vercelSubdomain: string | null;
  isPaused: boolean;
  savedDomains: SavedHostedDomain[];
  linkedStore: {
    id: string;
    name: string;
    subdomain: string;
    public_status: string | null;
    is_disabled: boolean | null;
    billing_status: string | null;
    hosted_site_paused_at: string | null;
  } | null;
}

export async function getLatestSavedDomainsForProject(
  adminClient: SupabaseClient,
  projectId: string,
  storeId?: string | null
): Promise<SavedHostedDomain[]> {
  let query = adminClient
    .from("admin_audit_logs")
    .select("metadata, created_at")
    .eq("action", "take_website_offline")
    .order("created_at", { ascending: false })
    .limit(20);

  if (storeId) {
    query = query.eq("site_id", storeId);
  }

  const { data } = await query;
  const rows = (data || []) as Array<{ metadata?: Record<string, unknown> | null }>;

  for (const row of rows) {
    const meta = row.metadata;
    if (
      meta &&
      meta.projectId === projectId &&
      Array.isArray(meta.domains) &&
      meta.domains.length > 0
    ) {
      return meta.domains as SavedHostedDomain[];
    }
  }
  return [];
}

export async function takeHostedWebsiteOffline(params: {
  adminClient: SupabaseClient;
  projectId: string;
  actorId: string;
  storeId?: string | null;
  reason?: string | null;
}): Promise<{ removedDomains: SavedHostedDomain[] }> {
  const { adminClient, projectId, actorId, storeId, reason } = params;
  const allDomains = await listDomainsForProject(projectId);
  const customDomains = allDomains.filter(
    (d) => !d.name.toLowerCase().endsWith(".vercel.app")
  );

  const savedDomains: SavedHostedDomain[] = customDomains.map((d) => ({
    name: d.name,
    redirect: d.redirect ?? null,
    redirectStatusCode: d.redirectStatusCode ?? null,
  }));

  if (savedDomains.length === 0) {
    throw new Error("This Vercel project has no custom domains attached to take offline.");
  }

  // Persist the domain list BEFORE removing any domain from Vercel so partial failures never lose it
  const { error: auditErr } = await adminClient.from("admin_audit_logs").insert({
    actor_id: actorId,
    site_id: storeId ?? null,
    action: "take_website_offline",
    reason: reason ?? "Taken offline by admin",
    metadata: {
      projectId,
      domains: savedDomains,
    },
    outcome: "success",
  });
  if (auditErr) {
    throw new Error(`Failed to save domain backup before taking offline: ${auditErr.message}`);
  }

  for (const d of savedDomains) {
    await removeDomainFromProject(projectId, d.name);
  }

  const now = new Date().toISOString();
  if (storeId) {
    const { error: storeErr } = await adminClient
      .from("stores")
      .update({ hosted_site_paused_at: now })
      .eq("id", storeId);
    if (storeErr) throw storeErr;
  }

  return { removedDomains: savedDomains };
}

export async function bringHostedWebsiteOnline(params: {
  adminClient: SupabaseClient;
  projectId: string;
  actorId: string;
  storeId?: string | null;
  reason?: string | null;
}): Promise<{ restoredDomains: SavedHostedDomain[] }> {
  const { adminClient, projectId, actorId, storeId, reason } = params;
  const savedDomains = await getLatestSavedDomainsForProject(
    adminClient,
    projectId,
    storeId
  );

  if (savedDomains.length === 0) {
    throw new Error(
      "No saved custom domains found from when this website was taken offline."
    );
  }

  // Re-add primary/target domains before redirect domains
  const sorted = [...savedDomains].sort((a, b) =>
    a.redirect && !b.redirect ? 1 : !a.redirect && b.redirect ? -1 : 0
  );

  for (const d of sorted) {
    await addDomainToProject(projectId, d.name, {
      redirect: d.redirect ?? null,
      redirectStatusCode: d.redirectStatusCode ?? null,
    });
  }

  if (storeId) {
    await adminClient
      .from("stores")
      .update({ hosted_site_paused_at: null })
      .eq("id", storeId);
  }

  await adminClient.from("admin_audit_logs").insert({
    actor_id: actorId,
    site_id: storeId ?? null,
    action: "bring_website_online",
    reason: reason ?? "Brought back online by admin",
    metadata: {
      projectId,
      domains: savedDomains,
    },
    outcome: "success",
  });

  return { restoredDomains: savedDomains };
}

export async function listTeamWebsites(
  adminClient: SupabaseClient
): Promise<HostedWebsiteSummary[]> {
  const [projects, storesRes, logsRes] = await Promise.all([
    listTeamProjects(),
    adminClient
      .from("stores")
      .select(
        "id, name, subdomain, public_status, is_disabled, billing_status, hosted_vercel_project_id, hosted_site_paused_at"
      )
      .not("hosted_vercel_project_id", "is", null),
    adminClient
      .from("admin_audit_logs")
      .select("action, metadata, created_at")
      .in("action", ["take_website_offline", "bring_website_online"])
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const storeByProject = new Map<string, HostedWebsiteSummary["linkedStore"]>();
  for (const s of (storesRes.data || []) as any[]) {
    if (s.hosted_vercel_project_id) {
      storeByProject.set(s.hosted_vercel_project_id, {
        id: s.id,
        name: s.name,
        subdomain: s.subdomain,
        public_status: s.public_status,
        is_disabled: s.is_disabled,
        billing_status: s.billing_status,
        hosted_site_paused_at: s.hosted_site_paused_at,
      });
    }
  }

  // Track latest offline/online state per projectId from audit logs
  const latestActionByProject = new Map<
    string,
    { action: string; domains: SavedHostedDomain[] }
  >();
  for (const log of (logsRes.data || []) as any[]) {
    const pid = log.metadata?.projectId;
    if (pid && !latestActionByProject.has(pid)) {
      latestActionByProject.set(pid, {
        action: log.action,
        domains: Array.isArray(log.metadata?.domains) ? log.metadata.domains : [],
      });
    }
  }

  const summaries = await Promise.all(
    projects.map(async (p) => {
      let domains: VercelProjectDomain[] = [];
      try {
        domains = await listDomainsForProject(p.id);
      } catch {
        domains = [];
      }
      const customDomains = domains.filter(
        (d) => !d.name.toLowerCase().endsWith(".vercel.app")
      );
      const vercelSubdomain =
        domains.find((d) => d.name.toLowerCase().endsWith(".vercel.app"))?.name ?? null;
      const linkedStore = storeByProject.get(p.id) ?? null;
      const latestLog = latestActionByProject.get(p.id);
      const isPaused = Boolean(
        linkedStore?.hosted_site_paused_at ||
          (latestLog?.action === "take_website_offline" && customDomains.length === 0)
      );

      return {
        projectId: p.id,
        projectName: p.name,
        framework: p.framework ?? null,
        updatedAt: p.updatedAt ?? null,
        customDomains,
        vercelSubdomain,
        isPaused,
        savedDomains: latestLog?.domains ?? [],
        linkedStore,
      };
    })
  );

  return summaries;
}
