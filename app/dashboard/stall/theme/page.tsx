"use client";

import Link from "next/link";
import { useState } from "react";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallConfirm } from "@/components/stalls/StallSheet";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { STALL_THEME_CODES } from "@/lib/billing/plans";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import { getAllThemes } from "@/lib/themes/registry";

export default function StallThemePage() {
  const stall = useActiveStall();
  const limits = getStallPlanLimits(stall.planName);
  const { data, error, reload } = useStallData<{ themeCode: string | null }>(stall.id, "branding");
  const [switching, setSwitching] = useState(false);
  const [wanted, setWanted] = useState<{ code: string; name: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const themes = getAllThemes().filter((theme) => STALL_THEME_CODES.has(theme.code));
  const currentCode = data?.themeCode ?? "replay-rack";
  const ordered = [...themes].sort((a, b) => Number(b.code === currentCode) - Number(a.code === currentCode));

  async function activate(theme: { code: string; name: string }) {
    setSwitching(true);
    setMessage(null);
    try {
      const res = await fetch("/api/dashboard/store/theme", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeCode: theme.code, storeId: stall.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) await reload();
      setMessage({
        ok: res.ok,
        text: res.ok ? `${theme.name} is on your stall.` : json.error || "We could not change the theme.",
      });
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Your theme did not change." });
    } finally {
      setSwitching(false);
    }
  }

  return (
    <>
      <StallPageHead title="Theme" badge={`${stall.name} · ${limits.shortLabel}`} />
      <StallMessage message={message} />
      {!data ? (
        <StallLoadState error={error} onRetry={reload} />
      ) : (
        <div className="pc-sd-plans">
          {ordered.map((theme) => {
            const current = theme.code === currentCode;
            return (
              <section key={theme.code} className={`pc-sd-card pc-sd-theme-card${current ? " is-wanted" : ""}`}>
                <img src={`/themes/${theme.code}/preview.png`} alt={`${theme.name} on a phone`} />
                <div>
                  <div className="pc-sd-feature-head">
                    <h2>{theme.name}</h2>
                    {current ? <span className="pc-sd-badge is-ok">On your stall</span> : null}
                  </div>
                  <p className="pc-sd-hint">{theme.description}</p>
                  <div className="pc-sd-row">
                    {current ? (
                      <Link href="/dashboard/theme/editor" className="pc-sd-btn is-primary">
                        Edit my design
                      </Link>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="pc-sd-btn is-primary"
                          disabled={switching}
                          onClick={() => setWanted(theme)}
                        >
                          Use this theme
                        </button>
                        <a
                          className="pc-sd-btn"
                          href={`/theme-preview/${theme.code}?showcase=1`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Preview
                        </a>
                      </>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
      <StallConfirm
        open={wanted !== null}
        title={`Use ${wanted?.name ?? "this theme"}?`}
        body="Your items, bio and links stay. Colours, pictures and text you changed in the current theme go back to the new theme's own."
        confirmLabel="Use this theme"
        onClose={() => setWanted(null)}
        onConfirm={() => {
          if (wanted) void activate(wanted);
        }}
      />
    </>
  );
}
