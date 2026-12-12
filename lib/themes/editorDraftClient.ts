export interface ThemeDraftPayload {
  themeCode: string;
  tokens: Record<string, unknown>;
  sections: Record<string, Record<string, unknown>>;
  sectionOrder: string[];
  logoUrl?: string;
}

export interface SaveThemeDraftResponse {
  success: true;
  hasDraft: true;
  draftUpdatedAt: string;
}

export interface PublishThemeDraftResponse {
  success: true;
  themeCode: string;
  sectionOrder: string[];
  publishedAt: string;
}

export interface DiscardThemeDraftResponse {
  success: true;
  hasDraft: false;
}

export interface ThemeDraftApiError {
  error: string;
  requiresUpgrade?: boolean;
  requiredPlan?: string;
  details?: Array<{ path: string; message: string }>;
}

export async function saveThemeDraft(
  storeId: string,
  payload: ThemeDraftPayload
): Promise<SaveThemeDraftResponse> {
  const res = await fetch(`/api/dashboard/stores/${encodeURIComponent(storeId)}/theme-config/draft`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as SaveThemeDraftResponse & ThemeDraftApiError;
  if (!res.ok) {
    throw new Error(data.error || "Failed to save draft");
  }
  return data;
}

export async function publishThemeDraft(
  storeId: string,
  payload?: ThemeDraftPayload
): Promise<PublishThemeDraftResponse> {
  const res = await fetch(`/api/dashboard/stores/${encodeURIComponent(storeId)}/theme-config/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
  });
  const data = (await res.json()) as PublishThemeDraftResponse & ThemeDraftApiError;
  if (!res.ok) {
    throw new Error(data.error || "Failed to publish theme");
  }
  return data;
}

export async function discardThemeDraft(
  storeId: string
): Promise<DiscardThemeDraftResponse> {
  const res = await fetch(`/api/dashboard/stores/${encodeURIComponent(storeId)}/theme-config/draft`, {
    method: "DELETE",
  });
  const data = (await res.json()) as DiscardThemeDraftResponse & ThemeDraftApiError;
  if (!res.ok) {
    throw new Error(data.error || "Failed to discard draft");
  }
  return data;
}
