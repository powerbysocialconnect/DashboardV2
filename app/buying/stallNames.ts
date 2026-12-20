import type { SupabaseClient } from "@supabase/supabase-js";

export async function stallNames(admin: SupabaseClient, ids: string[]) {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map<string, { name: string; subdomain: string }>();
  const { data, error } = await admin.from("stores").select("id, name, subdomain").in("id", wanted);
  if (error) throw error;
  return new Map((data ?? []).map((s) => [s.id as string, { name: s.name as string, subdomain: s.subdomain as string }]));
}
