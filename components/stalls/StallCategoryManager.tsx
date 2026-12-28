"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Check, X, Pencil } from "lucide-react";
import { buildStallCategoryTree, MAX_STALL_CATEGORY_NAME, type StallCategoryRow } from "@/lib/stalls/categories";
import { StallMessage } from "./StallDashboardShell";
import { useStallSay } from "@/components/stalls/useActiveStall";

interface StallCategoryManagerProps {
  storeId: string;
  categories: StallCategoryRow[];
  onChanged: () => Promise<void> | void;
}

export function StallCategoryManager({ storeId, categories, onChanged }: StallCategoryManagerProps) {
  const say = useStallSay();
  const tree = buildStallCategoryTree(categories);
  const [newMain, setNewMain] = useState("");
  const [addingSubFor, setAddingSubFor] = useState<string | null>(null);
  const [newSub, setNewSub] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const apiUrl = `/api/dashboard/stores/${storeId}/stall-categories`;

  async function request(method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>, okMsg: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(apiUrl, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: json.error || "Could not update categories. Please try again." });
        return false;
      }
      await onChanged();
      setMessage({ ok: true, text: okMsg });
      return true;
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Please try again." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addMain(e: React.FormEvent) {
    e.preventDefault();
    const name = newMain.trim();
    if (!name) return;
    const ok = await request("POST", { name }, `Added "${name}".`);
    if (ok) setNewMain("");
  }

  async function addSub(e: React.FormEvent, parentId: string) {
    e.preventDefault();
    const name = newSub.trim();
    if (!name) return;
    const ok = await request("POST", { name, parentId }, `Added subcategory "${name}".`);
    if (ok) {
      setNewSub("");
      setAddingSubFor(null);
    }
  }

  async function saveRename(e: React.FormEvent, id: string) {
    e.preventDefault();
    const name = editingName.trim();
    if (!name) return;
    const ok = await request("PATCH", { id, name }, `Renamed to "${name}".`);
    if (ok) {
      setEditingId(null);
      setEditingName("");
    }
  }

  async function moveSibling(ids: string[], index: number, delta: -1 | 1) {
    const next = [...ids];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    await request("PATCH", { order: next }, "Category order saved.");
  }

  async function removeCategory(id: string, name: string) {
    const ok = await request("DELETE", { id }, `Removed "${name}".`);
    if (ok) setConfirmDeleteId(null);
  }

  const mainIds = tree.map((n) => n.id);

  /** One category on one row: its name (or the rename form) and its icon buttons. */
  function row(id: string, name: string, ids: string[], index: number, onAddSub?: () => void) {
    if (editingId === id) {
      return (
        <form className="pc-owner-cat-row" onSubmit={(e) => saveRename(e, id)}>
          <input
            className="pc-owner-input"
            type="text"
            aria-label={`Rename ${name}`}
            maxLength={MAX_STALL_CATEGORY_NAME}
            value={editingName}
            onChange={(e) => setEditingName(e.target.value)}
            autoComplete="off"
            autoFocus
          />
          <button type="submit" className="pc-owner-icon-btn" aria-label="Save name" disabled={busy || !editingName.trim()}>
            <Check size={15} strokeWidth={1.6} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pc-owner-icon-btn"
            aria-label="Cancel rename"
            onClick={() => {
              setEditingId(null);
              setEditingName("");
            }}
          >
            <X size={15} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </form>
      );
    }
    const confirming = confirmDeleteId === id;
    return (
      <div className="pc-owner-cat-row">
        <span className="pc-owner-cat-name">{name}</span>
        {confirming ? (
          <>
            <button type="button" className="pc-owner-btn is-small is-danger" disabled={busy} onClick={() => void removeCategory(id, name)}>
              Remove
            </button>
            <button type="button" className="pc-owner-btn is-small" onClick={() => setConfirmDeleteId(null)}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="pc-owner-icon-btn"
              aria-label={`Move ${name} up`}
              disabled={busy || index === 0}
              onClick={() => void moveSibling(ids, index, -1)}
            >
              <ArrowUp size={15} strokeWidth={1.6} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="pc-owner-icon-btn"
              aria-label={`Move ${name} down`}
              disabled={busy || index === ids.length - 1}
              onClick={() => void moveSibling(ids, index, 1)}
            >
              <ArrowDown size={15} strokeWidth={1.6} aria-hidden="true" />
            </button>
            {onAddSub ? (
              <button type="button" className="pc-owner-icon-btn" aria-label={`Add subcategory to ${name}`} title="Add subcategory" onClick={onAddSub}>
                <Plus size={15} strokeWidth={1.6} aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              className="pc-owner-icon-btn"
              aria-label={`Rename ${name}`}
              onClick={() => {
                setEditingId(id);
                setEditingName(name);
              }}
            >
              <Pencil size={15} strokeWidth={1.6} aria-hidden="true" />
            </button>
            <button type="button" className="pc-owner-icon-btn" aria-label={`Delete ${name}`} onClick={() => setConfirmDeleteId(id)}>
              <Trash2 size={15} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <section id="categories" className="pc-owner-card pc-owner-cats">
      <h2>Categories</h2>
      <p className="pc-owner-cats-hint">
        {say("Organise your stall")} with main categories and optional subcategories (for example, Dresses &gt; Midi Dresses).
      </p>

      <StallMessage message={message} />

      <form className="pc-owner-cats-add" onSubmit={addMain}>
        <input
          className="pc-owner-input"
          type="text"
          aria-label="New main category"
          maxLength={MAX_STALL_CATEGORY_NAME}
          value={newMain}
          onChange={(e) => setNewMain(e.target.value)}
          placeholder="New category"
          autoComplete="off"
        />
        <button type="submit" className="pc-owner-btn is-primary" disabled={busy || !newMain.trim()}>
          Add category
        </button>
      </form>

      {tree.length === 0 ? (
        <p className="pc-owner-cats-hint">{say("No categories yet. Add one above to group items on your stall menu.")}</p>
      ) : (
        <ul className="pc-owner-cat-list">
          {tree.map((node, mainIdx) => {
            const subIds = node.children.map((c) => c.id);
            return (
              <li key={node.id}>
                {row(node.id, node.name, mainIds, mainIdx, () => {
                  setAddingSubFor(addingSubFor === node.id ? null : node.id);
                  setNewSub("");
                })}

                {node.children.length > 0 ? (
                  <ul className="pc-owner-cat-subs">
                    {node.children.map((sub, subIdx) => (
                      <li key={sub.id}>{row(sub.id, sub.name, subIds, subIdx)}</li>
                    ))}
                  </ul>
                ) : null}

                {addingSubFor === node.id ? (
                  <form className="pc-owner-cats-add is-sub" onSubmit={(e) => addSub(e, node.id)}>
                    <input
                      className="pc-owner-input"
                      type="text"
                      aria-label={`Subcategory under ${node.name}`}
                      maxLength={MAX_STALL_CATEGORY_NAME}
                      value={newSub}
                      onChange={(e) => setNewSub(e.target.value)}
                      placeholder={`Add to ${node.name}`}
                      autoComplete="off"
                      autoFocus
                    />
                    <button type="submit" className="pc-owner-btn is-primary" disabled={busy || !newSub.trim()}>
                      Add
                    </button>
                    <button
                      type="button"
                      className="pc-owner-icon-btn"
                      aria-label="Cancel"
                      onClick={() => {
                        setAddingSubFor(null);
                        setNewSub("");
                      }}
                    >
                      <X size={15} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
