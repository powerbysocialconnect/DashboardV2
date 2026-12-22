"use client";

import { useEffect, useState } from "react";
import { StallFieldSelect } from "@/components/stalls/StallFieldSelect";
import { IssueFailure, issueCall } from "./api";
import "./issues.css";

interface Setting {
  returnDays: number;
  choices: number[];
  problemDays: number;
}

/**
 * How long buyers can send things back for a change of mind. Owner only: for anyone else the server
 * refuses and nothing is shown. Business stalls have a fixed rule, private stalls an on/off switch,
 * Stores a choice of days.
 */
export function ReturnDaysSetting({ storeId, dropdown = false }: { storeId: string; /** Stall settings: the choices as one dropdown. */ dropdown?: boolean }) {
  const [setting, setSetting] = useState<Setting | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const url = `/api/dashboard/stores/${storeId}/issues/settings`;

  useEffect(() => {
    issueCall<Setting>(url)
      .then(setSetting)
      .catch((e) => {
        if (e instanceof IssueFailure && (e.status === 403 || e.status === 404)) setHidden(true);
        else setError(e instanceof Error ? e.message : "Could not load this setting.");
      });
  }, [url]);

  async function choose(days: number) {
    if (!setting || busy || days === setting.returnDays) return;
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await issueCall(url, { method: "PATCH", body: { returnDays: days } });
      setSetting({ ...setting, returnDays: days });
      setSaved(days === 0 ? "Saved. New orders will not have a change-of-mind return." : `Saved. New orders can be returned for ${days} days.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  if (hidden) return null;
  const fixed = setting && setting.choices.length === 1;
  const toggle = setting && !fixed && setting.choices.length === 2 && setting.choices[0] === 0;

  if (dropdown && setting && !fixed) {
    return (
      <div className="pc-sd-group">
        <div className="pc-sd-field">
          <label htmlFor="stall-return-window">Return window</label>
          <StallFieldSelect
            id="stall-return-window"
            value={String(setting.returnDays)}
            disabled={busy}
            onValueChange={(value) => void choose(Number(value))}
            options={setting.choices.map((d) => ({ value: String(d), label: d === 0 ? "No change-of-mind returns" : `${d} days` }))}
          />
          {saved ? (
            <p className="pc-sd-hint" role="status">
              {saved} Orders already placed keep what the buyer was promised, and problems can always be reported for {setting.problemDays} days.
            </p>
          ) : null}
          {error ? <p className="pc-sd-hint is-error" role="alert">{error}</p> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="pc-is">
      {!setting ? (
        error ? <p className="pc-is-error" role="alert">{error}</p> : <p className="pc-is-mute" role="status">Loading...</p>
      ) : (
        <>
          {fixed ? (
            <p>
              As a business seller you take back items for <b>{setting.choices[0]} days</b> after delivery when a buyer changes their mind, as the law requires. This cannot be changed.
            </p>
          ) : toggle ? (
            <label className="pc-is-switch">
              <input type="checkbox" role="switch" checked={setting.returnDays > 0} disabled={busy} onChange={(e) => void choose(e.target.checked ? setting.choices[1] : 0)} />
              Offer {setting.choices[1]}-day change-of-mind returns
            </label>
          ) : (
            <div className="pc-is-field">
              <span>Change-of-mind returns</span>
              <div className="pc-is-pills" role="group" aria-label="Return time in days">
                {setting.choices.map((d) => (
                  <button key={d} type="button" aria-pressed={setting.returnDays === d} disabled={busy} onClick={() => void choose(d)}>
                    {d} days
                  </button>
                ))}
              </div>
            </div>
          )}
          {toggle ? (
            <p className="pc-is-mute">
              {setting.returnDays > 0
                ? `Buyers can send items back for a change of mind within ${setting.returnDays} days of delivery.`
                : "Private sales don't include a change-of-mind return, unless you offer one."}
            </p>
          ) : null}
          <p className="pc-is-mute">
            This applies to new orders only. Orders already placed keep what the buyer was promised. Problems with an order, such as an item that is damaged, wrong or not as described, can always be reported for {setting.problemDays} days, whatever you choose here.
          </p>
          {saved ? <p className="pc-is-ok" role="status">{saved}</p> : null}
          {error ? <p className="pc-is-error" role="alert">{error}</p> : null}
        </>
      )}
    </div>
  );
}
