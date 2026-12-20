"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { DashIcon } from "@/components/stalls/StallIcon";
import { PlanBadge, StallMessage, StallPageHead, UpgradeLink } from "@/components/stalls/StallDashboardShell";
import { StallSheet } from "@/components/stalls/StallSheet";
import { useDraft } from "@/components/stalls/useDraft";
import { moveInList, useReorder } from "@/components/stalls/useReorder";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import type { StallSocialConfig, StallSocialNetwork, StallSocialShape } from "@/lib/stalls/social";

const DEFAULT_BG = "#E8EDFF";
const DEFAULT_FG = "#183B9C";

const SHAPES: Array<{ value: StallSocialShape; label: string; path: string; plusOnly?: boolean }> = [
  { value: "circle", label: "Circle", path: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z" },
  { value: "square", label: "Square", path: "M4 4h16v16H4z" },
  { value: "plain", label: "Plain", path: "M6 18 18 6M8 7h.1m8 10h.1", plusOnly: true },
  { value: "outline", label: "Outline", path: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zm-3 9h6", plusOnly: true },
];

function LockIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="11"
      height="11"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.25" y="7" width="9.5" height="6.5" rx="1.6" />
      <path d="M5.25 7V5a2.75 2.75 0 0 1 5.5 0v2" />
    </svg>
  );
}

function Logo({ network }: { network?: StallSocialNetwork }) {
  // The markup is cleaned when an admin saves it (sanitizeSvgMarkup).
  return <span className="pc-sd-logo" dangerouslySetInnerHTML={{ __html: network?.svg_markup ?? "" }} />;
}

function ColourPair({
  bg,
  fg,
  disabled,
  onChange,
}: {
  bg: string;
  fg: string;
  disabled?: boolean;
  onChange?: (colours: { bg?: string; fg?: string }) => void;
}) {
  return (
    <div className="pc-sd-swatch-grid">
      {(
        [
          ["bg", "Background colour", bg],
          ["fg", "Logo colour", fg],
        ] as const
      ).map(([key, label, value]) => (
        <label key={key}>
          <span className="pc-sd-hint">{label}</span>
          <span className="pc-sd-swatch-row">
            <input
              type="color"
              value={value}
              disabled={disabled}
              onChange={(e) => onChange?.({ [key]: e.target.value.toUpperCase() })}
            />
            <output>{value}</output>
          </span>
        </label>
      ))}
    </div>
  );
}

export function StallSocialIconsEditor({
  storeId,
  stallName,
  stallAvatar,
  planName,
  availableNetworks,
  initialConfig,
}: {
  storeId: string;
  stallName: string;
  stallAvatar: string | null;
  planName: string | null;
  availableNetworks: StallSocialNetwork[];
  initialConfig: StallSocialConfig;
}) {
  const limits = getStallPlanLimits(planName);
  const canColour = limits.allowSocialIconColours;
  const allowedShapes = limits.allowedSocialShapes;
  const canAllShapes = allowedShapes.length === 4;
  const { value: config, setValue, update, dirty, markSaved } = useDraft<StallSocialConfig>(
    `social:${storeId}`,
    initialConfig
  );
  const [previewShape, setPreviewShape] = useState<StallSocialShape | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const bySlug = useMemo(() => new Map(availableNetworks.map((n) => [n.slug, n])), [availableNetworks]);
  const items = config.items;
  const unused = availableNetworks.filter((n) => n.enabled && !items.some((i) => i.slug === n.slug));
  const allBg = config.allBgColor || DEFAULT_BG;
  const allFg = config.allFgColor || DEFAULT_FG;

  const { gripProps, rowProps } = useReorder("networks", items.length, (from, to) =>
    setValue((prev) => ({ ...prev, items: moveInList(prev.items, from, to) }))
  );
  const editItem = (slug: string, patch: Partial<StallSocialConfig["items"][number]>) =>
    setValue((prev) => ({ ...prev, items: prev.items.map((i) => (i.slug === slug ? { ...i, ...patch } : i)) }));

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/stall-settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stall_social_config: config }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) markSaved(config);
      setMessage({ ok: res.ok, text: res.ok ? "Social icons saved." : json.error || "We could not save your icons." });
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Your changes are kept on this device." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <StallPageHead
        title="Social icons"
        badge={`${stallName} · ${limits.shortLabel}`}
        back={{ href: "/dashboard/stall/settings", label: "Stall settings" }}
      />

      <section className="pc-sd-card pc-sd-live">
        <h2>Live stall preview</h2>
        <div className="pc-sd-stall-preview">
          <span className="pc-sd-identity">
            {stallAvatar ? <img src={stallAvatar} alt="" /> : null}
            <span>{stallName}</span>
          </span>
          <div className="pc-sd-marks" data-shape={previewShape ?? config.shape}>
            {items.map((item) => {
              const own = canColour && config.colourMode === "per";
              const bg = own ? item.bgColor || DEFAULT_BG : canColour ? allBg : DEFAULT_BG;
              const fg = own ? item.fgColor || DEFAULT_FG : canColour ? allFg : DEFAULT_FG;
              return (
                <span
                  key={item.slug}
                  className="pc-sd-mark"
                  title={bySlug.get(item.slug)?.name ?? item.slug}
                  style={{ "--mark-bg": bg, "--mark-fg": fg } as CSSProperties}
                >
                  <Logo network={bySlug.get(item.slug)} />
                </span>
              );
            })}
          </div>
        </div>
      </section>

      <div className="pc-sd-columns">
        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>Networks</h2>
            <div className="pc-sd-networks">
              {items.length === 0 ? (
                <p className="pc-sd-hint">No networks yet. Add one and it shows under your stall name.</p>
              ) : null}
              {items.map((item, index) => {
                const network = bySlug.get(item.slug);
                const name = network?.name ?? item.slug;
                return (
                  <div key={item.slug} className="pc-sd-network-row" {...rowProps(index)}>
                    <button {...gripProps(index, name)}>
                      <DashIcon name="grip" />
                    </button>
                    <label className="pc-sd-field">
                      <span className="pc-sd-network-name">
                        <Logo network={network} />
                        {name}
                      </span>
                      <input
                        type="text"
                        inputMode={item.slug === "website" ? "url" : "text"}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        aria-label={`${name} name or link`}
                        value={item.handle}
                        onChange={(e) => editItem(item.slug, { handle: e.target.value })}
                        placeholder="@yourname"
                      />
                    </label>
                    <button
                      type="button"
                      className="pc-sd-icon-btn"
                      aria-label={`Remove ${name}`}
                      onClick={() => update({ items: items.filter((i) => i.slug !== item.slug) })}
                    >
                      <DashIcon name="trash" />
                    </button>
                  </div>
                );
              })}
              <button type="button" className="pc-sd-btn" aria-haspopup="dialog" onClick={() => setPickerOpen(true)}>
                <DashIcon name="plus" />
                <span>Add network</span>
              </button>
            </div>
          </section>
        </div>

        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <div className="pc-sd-feature-head">
              <h2>Icon shape</h2>
              {canAllShapes ? <span className="pc-sd-badge">Plus / Pro</span> : <span className="pc-sd-badge is-neutral">Basic: 2 free</span>}
            </div>
            <div className="pc-sd-shapes">
              {SHAPES.map((shape) => {
                const locked = !(allowedShapes as readonly string[]).includes(shape.value);
                const selected = !locked && config.shape === shape.value;
                const isPreviewed = locked && previewShape === shape.value;
                return (
                  <button
                    key={shape.value}
                    type="button"
                    className={`pc-sd-btn${locked ? " is-shape-locked" : ""}${isPreviewed ? " is-previewing" : ""}`}
                    aria-pressed={locked ? undefined : selected}
                    aria-disabled={locked ? "true" : undefined}
                    onClick={() => {
                      if (locked) {
                        setPreviewShape(shape.value);
                      } else {
                        setPreviewShape(null);
                        update({ shape: shape.value });
                      }
                    }}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d={shape.path}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span>{shape.label}</span>
                    {locked ? (
                      <span className="pc-sd-shape-lock">
                        <LockIcon />
                        <span>{isPreviewed ? "Preview" : "Plus"}</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {previewShape ? (
              <div className="pc-sd-lock-note" role="status">
                <span>
                  Previewing <strong>{SHAPES.find((s) => s.value === previewShape)?.label}</strong> shape (Plus only) — not saved.
                </span>
                <button type="button" className="pc-sd-btn is-text" onClick={() => setPreviewShape(null)}>
                  Reset preview
                </button>
              </div>
            ) : !canAllShapes ? (
              <p className="pc-sd-hint">Tap Plain or Outline to preview them. Upgrade to Plus to save them on your stall.</p>
            ) : null}
          </section>

          <section className="pc-sd-card">
            <div className="pc-sd-feature-head">
              <h2>Icon colours</h2>
              {canColour ? <span className="pc-sd-badge">Plus / Pro</span> : <PlanBadge plan="Plus" />}
            </div>
            {canColour ? (
              <p className="pc-sd-hint">Set the background and logo colours together or per network.</p>
            ) : (
              <p className="pc-sd-lock-note">
                Basic uses your stall&apos;s theme colours. Upgrade to Plus to choose background and logo colours.
              </p>
            )}
            <div className="pc-sd-modes">
              {(
                [
                  ["all", "Same for all icons"],
                  ["per", "Per icon"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className="pc-sd-btn"
                  disabled={!canColour}
                  aria-pressed={canColour ? config.colourMode === mode : undefined}
                  onClick={() => update({ colourMode: mode })}
                >
                  {label}
                </button>
              ))}
            </div>
            {!canColour ? (
              <div className="pc-sd-colours">
                <h3>Theme colours</h3>
                <ColourPair bg={DEFAULT_BG} fg={DEFAULT_FG} disabled />
                <UpgradeLink plan="Plus" />
              </div>
            ) : config.colourMode === "all" ? (
              <div className="pc-sd-colours">
                <h3>All icons</h3>
                <ColourPair
                  bg={allBg}
                  fg={allFg}
                  onChange={({ bg, fg }) => update({ allBgColor: bg ?? allBg, allFgColor: fg ?? allFg })}
                />
              </div>
            ) : (
              items.map((item) => (
                <div key={item.slug} className="pc-sd-colours">
                  <h3>{bySlug.get(item.slug)?.name ?? item.slug}</h3>
                  <ColourPair
                    bg={item.bgColor || DEFAULT_BG}
                    fg={item.fgColor || DEFAULT_FG}
                    onChange={({ bg, fg }) =>
                      editItem(item.slug, { ...(bg ? { bgColor: bg } : {}), ...(fg ? { fgColor: fg } : {}) })
                    }
                  />
                </div>
              ))
            )}
          </section>

          <div className="pc-sd-savebar" data-save-bar>
            <StallMessage message={message} />
            <button type="button" className="pc-sd-btn is-primary" disabled={saving || !dirty} onClick={save}>
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
      </div>

      <StallSheet open={pickerOpen} title="Add network" onClose={() => setPickerOpen(false)}>
        {unused.length === 0 ? (
          <p className="pc-sd-hint">You have added every network.</p>
        ) : (
          <ul className="pc-sd-picker">
            {unused.map((network) => (
              <li key={network.slug}>
                <button
                  type="button"
                  className="pc-sd-btn"
                  onClick={() => {
                    update({
                      items: [...items, { slug: network.slug, handle: "", bgColor: DEFAULT_BG, fgColor: DEFAULT_FG }],
                    });
                    setPickerOpen(false);
                  }}
                >
                  <span className="pc-sd-network-name">
                    <Logo network={network} />
                    {network.name}
                  </span>
                  <DashIcon name="plus" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </StallSheet>
    </>
  );
}
