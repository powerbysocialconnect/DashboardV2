"use client";

import { StallLoadState } from "@/components/stalls/StallDashboardShell";
import { StallSocialIconsEditor } from "@/components/stalls/StallSocialIconsEditor";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import {
  DEFAULT_STALL_SOCIAL_CONFIG,
  type StallSocialConfig,
  type StallSocialNetwork,
} from "@/lib/stalls/social";

type SettingsData = {
  store: { logo_url: string | null; stall_social_config: StallSocialConfig | null };
  networks: StallSocialNetwork[];
};

export default function StallSocialIconsPage() {
  const stall = useActiveStall();
  const { data, error, reload } = useStallData<SettingsData>(stall.id, "stall-settings");
  if (!data) {
    return (
      <div className="pc-owner-page is-social-icons">
        <StallLoadState error={error} onRetry={reload} />
      </div>
    );
  }
  const saved = data.store.stall_social_config;
  return (
    <StallSocialIconsEditor
      storeId={stall.id}
      stallName={stall.name}
      stallAvatar={data.store.logo_url}
      planName={stall.planName}
      availableNetworks={data.networks}
      initialConfig={saved?.items ? saved : DEFAULT_STALL_SOCIAL_CONFIG}
    />
  );
}
