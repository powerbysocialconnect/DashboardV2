import type { SupabaseClient } from "@supabase/supabase-js";

export interface StallSummary {
  name: string;
  subdomain: string;
  custom_domain: string | null;
}

export async function stallNames(admin: SupabaseClient, ids: string[]) {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map<string, StallSummary>();
  const { data, error } = await admin
    .from("stores")
    .select("id, name, subdomain, custom_domain")
    .in("id", wanted);
  if (error) throw error;
  return new Map(
    (data ?? []).map((s) => [
      s.id as string,
      {
        name: s.name as string,
        subdomain: s.subdomain as string,
        custom_domain: (s.custom_domain as string | null) ?? null,
      },
    ])
  );
}
