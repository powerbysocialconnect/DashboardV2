"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { dayTime, money, statusLabel, statusTone, type IssueEvent, type IssueRequest } from "./api";
import { PhotoProblem, preparePhoto } from "./photos";
import { issueCall } from "./api";
import "./issues.css";

const Svg = ({ children, size = 18 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
export const XIcon = () => (
  <Svg>
    <path d="M18 6 6 18M6 6l12 12" />
  </Svg>
);
export const ImageIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m21 16-5-5-9 9" />
  </Svg>
);
export const CameraIcon = () => (
  <Svg>
    <path d="M14.5 4h-5L8 6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3z" />
    <circle cx="12" cy="13" r="3.5" />
  </Svg>
);

/** A modal box. A bottom sheet on phones. Not tied to any one dashboard's styles. */
export function IssueDialog({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="pc-is-dialog"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open ? (
        <div className="pc-is pc-is-dialog-body">
          <div className="pc-is-dialog-head">
            <h2>{title}</h2>
            <button type="button" className="pc-is-close" aria-label="Close" onClick={onClose}>
              <XIcon />
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

export function StatusPill({ request, viewer }: { request: IssueRequest; viewer: "buyer" | "seller" | "admin" }) {
  const tone = statusTone(request.status);
  return <span className={`pc-is-pill${tone === "good" ? " is-good" : tone === "bad" ? " is-bad" : tone === "mute" ? " is-mute" : ""}`}>{statusLabel(request, viewer)}</span>;
}

const WHO: Record<string, (viewer: string) => string> = {
  buyer: (v) => (v === "buyer" ? "You" : "Buyer"),
  seller: (v) => (v === "seller" ? "You" : "Seller"),
  admin: () => "PixeoCommerce",
  system: () => "PixeoCommerce",
};

function eventTitle(e: IssueEvent, viewer: "buyer" | "seller" | "admin") {
  const who = (WHO[e.from] ?? (() => "Someone"))(viewer);
  switch (e.kind) {
    case "opened":
      return `${who} sent this request`;
    case "reply":
      return e.from === "buyer" ? `${who} added a message` : e.status === "under_review" ? `${who} asked for more information` : `${who} replied`;
    case "approve":
      return `${who} approved a refund`;
    case "reject":
      return `${who} declined this request`;
    case "advise":
      return `${who} advised the store`;
    case "escalate":
      return e.from === "system" ? "Passed to PixeoCommerce because no one replied in time" : `${who} asked PixeoCommerce to look at this`;
    case "cancel":
      return `${who} withdrew this request`;
    case "refunded":
      return "Refund paid";
    case "refund_failed":
      return "The refund did not go through";
    case "order_refunded":
      return "Order refunded in full";
    default:
      return `${who} updated this request`;
  }
}

export function Timeline({ events, viewer }: { events: IssueEvent[]; viewer: "buyer" | "seller" | "admin" }) {
  return (
    <ol className="pc-is-timeline" aria-label="What has happened so far">
      {events.map((e, i) => (
        <li key={e.id} className={`${i === events.length - 1 ? "is-current" : ""}${e.kind === "refunded" || e.kind === "approve" ? " is-good" : e.kind === "reject" || e.kind === "refund_failed" ? " is-bad" : ""}`}>
          <strong>{eventTitle(e, viewer)}</strong>
          <time dateTime={e.at}>{dayTime(e.at)}</time>
          {viewer !== "buyer" && e.audience && e.audience !== "all" ? (
            <span className="pc-is-private">{e.audience === "admin" ? "Staff only" : "Seller only"}</span>
          ) : null}
          {e.note ? <p>{e.note}</p> : null}
        </li>
      ))}
    </ol>
  );
}

export function Photos({ request }: { request: IssueRequest }) {
  if (request.photosDeletedAt) return <p className="pc-is-mute">Photos were deleted after the request closed.</p>;
  const shown = request.photos.filter((p) => p.url);
  if (!shown.length) return null;
  return (
    <div className="pc-is-photos">
      {shown.map((p, i) => (
        <a key={p.id} href={p.url!} target="_blank" rel="noreferrer" aria-label={`Open photo ${i + 1}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.url!} alt={`Photo ${i + 1}`} loading="lazy" />
        </a>
      ))}
    </div>
  );
}

export interface Picked {
  key: string;
  name: string;
  preview: string;
  state: "ready" | "preparing" | "uploading" | "done" | "failed";
  blob?: Blob;
  error?: string;
}

/** Chosen photos, shrunk in the browser. Sent one at a time by the caller, once the request exists. */
export function PhotoPicker({ picked, setPicked, max, disabled }: { picked: Picked[]; setPicked: (fn: (p: Picked[]) => Picked[]) => void; max: number; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setNotice("");
    const room = Math.max(0, max - picked.length);
    const chosen = Array.from(files);
    if (chosen.length > room) setNotice(room === 0 ? `You can add up to ${max} photos.` : `You can add up to ${max} photos. Only the first ${room} were used.`);
    for (const file of chosen.slice(0, room)) {
      const key = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`;
      const preview = URL.createObjectURL(file);
      setPicked((all) => [...all, { key, name: file.name, preview, state: "preparing" }]);
      try {
        const blob = await preparePhoto(file);
        setPicked((all) => all.map((p) => (p.key === key ? { ...p, blob, state: "ready" } : p)));
      } catch (err) {
        const error = err instanceof PhotoProblem ? err.message : "That photo could not be prepared.";
        setPicked((all) => all.map((p) => (p.key === key ? { ...p, state: "failed", error } : p)));
      }
    }
    if (input.current) input.current.value = "";
  }

  return (
    <div className="pc-is-field">
      <span>Photos (optional)</span>
      <div className="pc-is-photos">
        {picked.map((p) => (
          <div key={p.key} className={`pc-is-thumb${p.state === "failed" ? " is-failed" : ""}`}>
            {p.state === "failed" ? (
              <span className="pc-is-thumb-icon" aria-hidden="true"><ImageIcon /></span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.preview} alt="" />
            )}
            {p.state !== "ready" ? (
              <span className="pc-is-thumb-state">
                {p.state === "preparing" ? "Preparing" : p.state === "uploading" ? "Uploading" : p.state === "done" ? "Sent" : "Failed"}
              </span>
            ) : null}
            {!disabled && p.state !== "uploading" && p.state !== "done" ? (
              <button type="button" className="pc-is-thumb-x" aria-label={`Remove ${p.name}`} onClick={() => setPicked((all) => all.filter((x) => x.key !== p.key))}>
                <XIcon />
              </button>
            ) : null}
          </div>
        ))}
        {picked.length < max && !disabled ? (
          <button type="button" className="pc-is-add" onClick={() => input.current?.click()}>
            <CameraIcon />
            Add photo
          </button>
        ) : null}
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void add(e.target.files)} />
      {picked.filter((p) => p.state === "failed" && p.error && !p.blob).map((p) => (
        <p key={p.key} className="pc-is-error" role="alert">
          {p.name}: {p.error}
        </p>
      ))}
      {notice ? <p className="pc-is-note" role="status">{notice}</p> : null}
      <span className="pc-is-mute" style={{ fontWeight: 400 }}>Up to {max} photos. We shrink them for you.</span>
    </div>
  );
}

/** Sends the ready photos one by one. Returns how many did not go. */
export async function uploadPicked(requestId: string, picked: Picked[], setPicked: (fn: (p: Picked[]) => Picked[]) => void, token?: string) {
  let failed = 0;
  for (const p of picked) {
    if (p.state !== "ready" && p.state !== "failed") continue;
    if (!p.blob) {
      failed += 1;
      continue;
    }
    setPicked((all) => all.map((x) => (x.key === p.key ? { ...x, state: "uploading", error: undefined } : x)));
    try {
      await issueCall(`/api/buying/issues/${requestId}/photos`, { raw: p.blob, token });
      setPicked((all) => all.map((x) => (x.key === p.key ? { ...x, state: "done" } : x)));
    } catch (err) {
      failed += 1;
      const error = err instanceof Error ? err.message : "This photo did not upload.";
      setPicked((all) => all.map((x) => (x.key === p.key ? { ...x, state: "failed", error } : x)));
    }
  }
  return failed;
}

export function RequestFacts({ request, viewer }: { request: IssueRequest; viewer: "buyer" | "seller" | "admin" }) {
  const cur = request.currency;
  return (
    <dl className="pc-is-facts">
      <div>
        <dt>Reason</dt>
        <dd>{request.reasonLabel}</dd>
      </div>
      <div>
        <dt>Refund asked for</dt>
        <dd>{money(request.requestedMinor, cur)}</dd>
      </div>
      {request.refundMinor !== null ? (
        <div>
          <dt>Refund approved</dt>
          <dd>{money(request.refundMinor, cur)}</dd>
        </div>
      ) : null}
      <div>
        <dt>Sent</dt>
        <dd>{dayTime(request.createdAt)}</dd>
      </div>
      {viewer !== "buyer" && request.sellerDeductionMinor ? (
        <div>
          <dt>Taken from seller payout</dt>
          <dd>{money(request.sellerDeductionMinor, cur)}</dd>
        </div>
      ) : null}
    </dl>
  );
}

export function Lines({ request }: { request: IssueRequest }) {
  if (!request.items?.length) return <p className="pc-is-mute">Whole order</p>;
  return (
    <ul className="pc-is-lines">
      {request.items.map((i) => (
        <li key={i.index}>
          <span>
            {i.name}
            {i.quantity > 1 ? ` x ${i.quantity}` : ""}
          </span>
          {i.valueMinor !== undefined ? <span>{money(i.valueMinor, request.currency)}</span> : null}
        </li>
      ))}
    </ul>
  );
}
