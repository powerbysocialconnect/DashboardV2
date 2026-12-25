export interface StaffServiceInput {
  service_id: string;
  price_minor_override?: number | null;
  duration_mins_override?: number | null;
}

export interface ExistingStaffServiceRow {
  service_id: string;
  price_minor_override: number | null;
  duration_mins_override: number | null;
}

export interface MergedStaffServiceRow {
  store_id: string;
  staff_id: string;
  service_id: string;
  price_minor_override: number | null;
  duration_mins_override: number | null;
}

/**
 * Merges incoming staff-service assignments with existing overrides so callers
 * that only send `{ service_id }` preserve custom prices and durations on kept services.
 * Passing `null` explicitly still clears an override; unticked services are dropped.
 */
export function mergeStaffServiceRows(
  storeId: string,
  staffId: string,
  incoming: StaffServiceInput[],
  existing: ExistingStaffServiceRow[]
): { rows: MergedStaffServiceRow[]; removedServiceIds: string[] } {
  const existingByService = new Map<string, ExistingStaffServiceRow>();
  for (const row of existing) {
    existingByService.set(row.service_id, row);
  }

  const deduped = new Map<string, StaffServiceInput>();
  for (const item of incoming) {
    deduped.set(item.service_id, item);
  }

  const rows: MergedStaffServiceRow[] = [];
  for (const item of deduped.values()) {
    const prev = existingByService.get(item.service_id);
    rows.push({
      store_id: storeId,
      staff_id: staffId,
      service_id: item.service_id,
      price_minor_override:
        item.price_minor_override !== undefined
          ? item.price_minor_override
          : prev?.price_minor_override ?? null,
      duration_mins_override:
        item.duration_mins_override !== undefined
          ? item.duration_mins_override
          : prev?.duration_mins_override ?? null,
    });
  }

  const keptIds = new Set(rows.map((r) => r.service_id));
  const removedServiceIds = existing
    .map((r) => r.service_id)
    .filter((serviceId) => !keptIds.has(serviceId));

  return { rows, removedServiceIds };
}

/**
 * Persists a staff member's service assignments while preserving existing
 * price/duration overrides for kept services whenever those fields are omitted.
 */
export async function syncStaffServices(
  admin: any,
  storeId: string,
  staffId: string,
  incoming: StaffServiceInput[]
): Promise<{ error: string | null }> {
  const { data: existingRows, error: fetchErr } = await admin
    .from("booking_staff_services")
    .select("service_id, price_minor_override, duration_mins_override")
    .eq("store_id", storeId)
    .eq("staff_id", staffId);
  if (fetchErr) return { error: fetchErr.message };

  const { rows, removedServiceIds } = mergeStaffServiceRows(
    storeId,
    staffId,
    incoming,
    (existingRows ?? []) as ExistingStaffServiceRow[]
  );

  if (rows.length > 0) {
    const { error: upsertErr } = await admin
      .from("booking_staff_services")
      .upsert(rows, { onConflict: "staff_id,service_id" });
    if (upsertErr) return { error: upsertErr.message };
  }

  if (removedServiceIds.length > 0) {
    const { error: delErr } = await admin
      .from("booking_staff_services")
      .delete()
      .eq("store_id", storeId)
      .eq("staff_id", staffId)
      .in("service_id", removedServiceIds);
    if (delErr) return { error: delErr.message };
  }

  return { error: null };
}
