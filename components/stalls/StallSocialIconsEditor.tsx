"use client";

import { useContext, useMemo, useState, type CSSProperties } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import { DashIcon } from "@/components/stalls/StallIcon";
import { PlanBadge, StallMessage, StallPageHead, UpgradeLink } from "@/components/stalls/StallDashboardShell";
import { AdminMenu, AdminMenuItem, ADMIN_ICON } from "@/components/stalls/StallAdminMenu";
import { useDraft } from "@/components/stalls/useDraft";
import { moveInList, useReorder } from "@/components/stalls/useReorder";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import type { StallSocialConfig, StallSocialNetwork, StallSocialShape } from "@/lib/stalls/social";
import { ActiveStallContext, useStallSay } from "@/components/stalls/useActiveStall";

const DEFAULT_BG = "#E8EDFF";
const DEFAULT_FG = "#183B9C";

const SHAPES: Array<{ value: StallSocialShape; label: string }> = [
  { value: "circle", label: "Circle" },
  { value: "square", label: "Square" },
  { value: "plain", label: "Plain" },
  { value: "outline", label: "Outline" },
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

const SWATCHES = ["#18181B", "#984A39", "#27563B", "#3F546D", "#FFFFFF", DEFAULT_BG, DEFAULT_FG];

function ColourField({
  label,
  title,
  value,
  disabled,
  onChange,
}: {
  label: string;
  /** The full name, for the picker heading and screen readers. */
  title: string;
  value: string;
  disabled?: boolean;
  onChange?: (colour: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="pc-owner-colour">
      <span className="pc-owner-colour-label">{label}</span>
      <Popover.Root onOpenChange={() => setDraft(null)}>
        <Popover.Trigger asChild>
          <button type="button" className="pc-owner-colour-btn" disabled={disabled} aria-label={`${title[0].toUpperCase()}${title.slice(1)}: ${value}`}>
            <i style={{ background: value }} />
            <span>{value}</span>
            <ChevronDown {...ADMIN_ICON} size={14} aria-hidden="true" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="pc-owner-colour-pop" sideOffset={6} align="end" collisionPadding={12}>
            <strong>Choose {title}</strong>
            <div className="pc-owner-swatches">
              {SWATCHES.map((colour) => (
                <button
                  key={colour}
                  type="button"
                  aria-label={colour}
                  aria-pressed={colour === value.toUpperCase()}
                  style={{ background: colour }}
                  onClick={() => {
                    setDraft(null);
                    onChange?.(colour);
                  }}
                >
                  {colour === value.toUpperCase() ? <Check {...ADMIN_ICON} size={14} aria-hidden="true" /> : null}
                </button>
              ))}
            </div>
            <input
              aria-label={`${title} code`}
              value={draft ?? value}
              maxLength={7}
              spellCheck={false}
              onChange={(e) => {
                const next = e.target.value.toUpperCase();
                setDraft(next);
                if (/^#[0-9A-F]{6}$/.test(next)) onChange?.(next);
              }}
              onBlur={() => setDraft(null)}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

function ColourPair({
  bg,
  fg,
  short = false,
  disabled,
  onChange,
}: {
  bg: string;
  fg: string;
  /** Short labels and side by side, for the row under a network. */
  short?: boolean;
  disabled?: boolean;
  onChange?: (colours: { bg?: string; fg?: string }) => void;
}) {
  return (
    <div className={short ? "pc-owner-colour-pair" : "pc-owner-colour-pair is-stacked"}>
      <ColourField label={short ? "Background" : "Background colour"} title="background colour" value={bg} disabled={disabled} onChange={(value) => onChange?.({ bg: value })} />
      <ColourField label={short ? "Logo" : "Logo colour"} title="logo colour" value={fg} disabled={disabled} onChange={(value) => onChange?.({ fg: value })} />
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
  const say = useStallSay();
  const itemRoom = useContext(ActiveStallContext)?.itemRoom;
  const limits = getStallPlanLimits(planName);
  const canColour = limits.allowSocialIconColours;
  const allowedShapes = limits.allowedSocialShapes;
  const canAllShapes = allowedShapes.length === 4;
  const { value: config, setValue, update, dirty, markSaved } = useDraft<StallSocialConfig>(
    `social:${storeId}`,
    initialConfig
  );
  const [previewShape, setPreviewShape] = useState<StallSocialShape | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const bySlug = useMemo(() => new Map(availableNetworks.map((n) => [n.slug, n])), [availableNetworks]);
  const items = config.items;
  const sample = bySlug.get("instagram") ?? availableNetworks[0];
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
    <div className="pc-owner-page is-social-icons">
      <StallPageHead title="Social icons" />
      <div className="pc-owner-social">

      <section className="pc-sd-card pc-sd-live">
        <h2>{say("Live stall preview")}</h2>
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

        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>Networks</h2>
            <div className="pc-sd-networks">
              {items.length === 0 ? (
                <p className="pc-sd-hint">{say("No networks yet. Add one and it shows under your stall name.")}</p>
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
                      <X {...ADMIN_ICON} aria-hidden="true" />
                    </button>
                    {canColour && config.colourMode === "per" ? (
                      <ColourPair
                        short
                        bg={item.bgColor || DEFAULT_BG}
                        fg={item.fgColor || DEFAULT_FG}
                        onChange={({ bg, fg }) =>
                          editItem(item.slug, { ...(bg ? { bgColor: bg } : {}), ...(fg ? { fgColor: fg } : {}) })
                        }
                      />
                    ) : null}
                  </div>
                );
              })}
              <AdminMenu
                label="Add network" className="pc-owner-network-menu"
                align="start"
                trigger={
                  <button type="button" className="pc-sd-btn pc-owner-add-network">
                    <Plus {...ADMIN_ICON} aria-hidden="true" />
                    <span>Add network</span>
                  </button>
                }
              >
                {unused.length === 0 ? <AdminMenuItem disabled>You have added every network.</AdminMenuItem> : null}
                {unused.map((network) => (
                  <AdminMenuItem
                    key={network.slug}
                    icon={<Logo network={network} />}
                    onSelect={() =>
                      update({
                        items: [...items, { slug: network.slug, handle: "", bgColor: DEFAULT_BG, fgColor: DEFAULT_FG }],
                      })
                    }
                  >
                    {network.name}
                  </AdminMenuItem>
                ))}
              </AdminMenu>
            </div>
          </section>

          <section className="pc-sd-card">
            <div className="pc-sd-feature-head">
              <h2>Icon shape</h2>
              {canAllShapes || itemRoom ? null : <span className="pc-sd-badge is-neutral">Basic: 2 free</span>}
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
                    <span className="pc-owner-shape-sample" data-shape={shape.value} aria-hidden="true">
                      <Logo network={sample} />
                    </span>
                    <span>{shape.label}</span>
                    {locked ? (
                      <span className="pc-sd-shape-lock">
                        <LockIcon />
                        {itemRoom ? <span className="sr-only">Locked</span> : <span>{isPreviewed ? "Preview" : "Plus"}</span>}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {previewShape ? (
              <div className="pc-sd-lock-note" role="status">
                <span>
                  Previewing <strong>{SHAPES.find((s) => s.value === previewShape)?.label}</strong> shape. It is {itemRoom ? "locked" : "Plus only"}, so it is not saved.
                </span>
                <button type="button" className="pc-sd-btn is-text" onClick={() => setPreviewShape(null)}>
                  Reset preview
                </button>
              </div>
            ) : !canAllShapes ? (
              <p className="pc-sd-hint">{itemRoom ? "Tap Plain or Outline to preview them." : say("Tap Plain or Outline to preview them. Upgrade to Plus to save them on your stall.")}</p>
            ) : null}
          </section>

          <section className="pc-sd-card">
            <div className="pc-sd-feature-head">
              <h2>Icon colours</h2>
              {canColour ? null : <PlanBadge plan="Plus" />}
            </div>
            {canColour ? null : (
              <p className="pc-sd-lock-note">
                {say("Basic uses your stall's theme colours.")}{itemRoom ? null : " Upgrade to Plus to choose background and logo colours."}
              </p>
            )}
            <div className="pc-sd-modes">
              {(
                [
                  ["all", "Same for all"],
                  ["per", "Per network"],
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
                <ColourPair
                  bg={allBg}
                  fg={allFg}
                  onChange={({ bg, fg }) => update({ allBgColor: bg ?? allBg, allFgColor: fg ?? allFg })}
                />
              </div>
            ) : (
              <p className="pc-sd-hint">Edit colours in the network rows above.</p>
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

    </div>
  );
}
