"use client";

import { ThemeEditor } from "@/components/theme-editor/ThemeEditor";

interface StoreThemeEditorTabProps {
  storeId: string;
}

export function StoreThemeEditorTab({ storeId }: StoreThemeEditorTabProps) {
  return (
    <ThemeEditor
      storeId={storeId}
      mode="admin"
      configEndpoint={`/api/admin/stores/${storeId}/theme-config`}
      uploadEndpoint={`/api/admin/stores/${storeId}/theme-assets`}
      allowThemeSwitch={false}
      embedded={true}
    />
  );
}
