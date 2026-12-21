"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Check, X, Pencil } from "lucide-react";
import { buildStallCategoryTree, MAX_STALL_CATEGORY_NAME, type StallCategoryRow } from "@/lib/stalls/categories";
import { StallMessage } from "./StallDashboardShell";

interface StallCategoryManagerProps {
  storeId: string;
  categories: StallCategoryRow[];
  onChanged: () => Promise<void> | void;
}

const INPUT_STYLE: React.CSSProperties = {
  outline: "none",
  boxShadow: "none",
};

export function StallCategoryManager({ storeId, categories, onChanged }: StallCategoryManagerProps) {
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

  return (
    <section id="categories" className="pc-sd-card" style={{ marginTop: 24 }}>
      <header className="pc-sd-feature-head" style={{ marginBottom: 12 }}>
        <div>
          <h2>Categories</h2>
          <p className="pc-sd-hint" style={{ marginTop: 4 }}>
            Organise your stall with main categories and optional subcategories (for example, Dresses &gt; Midi Dresses).
          </p>
        </div>
      </header>

      <StallMessage message={message} />

      <form
        onSubmit={addMain}
        style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}
      >
        <label className="pc-sd-field" style={{ flex: "1 1 200px", margin: 0 }}>
          <span className="sr-only">New main category</span>
          <input
            type="text"
            maxLength={MAX_STALL_CATEGORY_NAME}
            value={newMain}
            onChange={(e) => setNewMain(e.target.value)}
            placeholder="New main category (e.g. Dresses)"
            autoComplete="off"
            style={INPUT_STYLE}
          />
        </label>
        <button type="submit" className="pc-sd-btn is-primary" disabled={busy || !newMain.trim()}>
          <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Add category</span>
        </button>
      </form>

      {tree.length === 0 ? (
        <p className="pc-sd-hint">No categories yet. Add one above to group items on your stall menu.</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
          {tree.map((node, mainIdx) => {
            const subIds = node.children.map((c) => c.id);
            return (
              <li
                key={node.id}
                style={{
                  border: "1px solid var(--pc-sd-line, #e5e5e5)",
                  borderRadius: 6,
                  padding: "10px 12px",
                  background: "var(--pc-sd-surface, #fff)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  {editingId === node.id ? (
                    <form
                      onSubmit={(e) => saveRename(e, node.id)}
                      style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 180px" }}
                    >
                      <label className="pc-sd-field" style={{ flex: 1, minWidth: 120, margin: 0 }}>
                        <span className="sr-only">Rename category</span>
                        <input
                          type="text"
                          maxLength={MAX_STALL_CATEGORY_NAME}
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          autoComplete="off"
                          autoFocus
                          style={INPUT_STYLE}
                        />
                      </label>
                      <button type="submit" className="pc-sd-btn" aria-label="Save name" disabled={busy || !editingName.trim()}>
                        <Check size={14} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="pc-sd-btn"
                        aria-label="Cancel rename"
                        onClick={() => {
                          setEditingId(null);
                          setEditingName("");
                        }}
                      >
                        <X size={14} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </form>
                  ) : (
                    <strong style={{ fontSize: 14, fontWeight: 600 }}>{node.name}</strong>
                  )}

                  <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="pc-sd-btn"
                      aria-label={`Move ${node.name} up`}
                      disabled={busy || mainIdx === 0}
                      onClick={() => void moveSibling(mainIds, mainIdx, -1)}
                    >
                      <ArrowUp size={14} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="pc-sd-btn"
                      aria-label={`Move ${node.name} down`}
                      disabled={busy || mainIdx === tree.length - 1}
                      onClick={() => void moveSibling(mainIds, mainIdx, 1)}
                    >
                      <ArrowDown size={14} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="pc-sd-btn"
                      onClick={() => {
                        setAddingSubFor(addingSubFor === node.id ? null : node.id);
                        setNewSub("");
                      }}
                    >
                      <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Subcategory</span>
                    </button>
                    <button
                      type="button"
                      className="pc-sd-btn"
                      aria-label={`Rename ${node.name}`}
                      onClick={() => {
                        setEditingId(node.id);
                        setEditingName(node.name);
                      }}
                    >
                      <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    {confirmDeleteId === node.id ? (
                      <>
                        <button
                          type="button"
                          className="pc-sd-btn is-danger"
                          disabled={busy}
                          onClick={() => void removeCategory(node.id, node.name)}
                        >
                          Remove
                        </button>
                        <button type="button" className="pc-sd-btn" onClick={() => setConfirmDeleteId(null)}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="pc-sd-btn"
                        aria-label={`Delete ${node.name}`}
                        onClick={() => setConfirmDeleteId(node.id)}
                      >
                        <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {node.children.length > 0 ? (
                  <ul
                    style={{
                      listStyle: "none",
                      margin: "10px 0 0",
                      padding: "0 0 0 16px",
                      borderLeft: "2px solid var(--pc-sd-line, #e5e5e5)",
                      display: "grid",
                      gap: 6,
                    }}
                  >
                    {node.children.map((sub, subIdx) => (
                      <li
                        key={sub.id}
                        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}
                      >
                        {editingId === sub.id ? (
                          <form
                            onSubmit={(e) => saveRename(e, sub.id)}
                            style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 160px" }}
                          >
                            <label className="pc-sd-field" style={{ flex: 1, minWidth: 120, margin: 0 }}>
                              <span className="sr-only">Rename category</span>
                              <input
                                type="text"
                                maxLength={MAX_STALL_CATEGORY_NAME}
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                autoComplete="off"
                                autoFocus
                                style={INPUT_STYLE}
                              />
                            </label>
                            <button type="submit" className="pc-sd-btn" aria-label="Save name" disabled={busy || !editingName.trim()}>
                              <Check size={14} strokeWidth={1.75} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="pc-sd-btn"
                              aria-label="Cancel rename"
                              onClick={() => {
                                setEditingId(null);
                                setEditingName("");
                              }}
                            >
                              <X size={14} strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          </form>
                        ) : (
                          <span style={{ fontSize: 13 }}>{sub.name}</span>
                        )}

                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <button
                            type="button"
                            className="pc-sd-btn"
                            aria-label={`Move ${sub.name} up`}
                            disabled={busy || subIdx === 0}
                            onClick={() => void moveSibling(subIds, subIdx, -1)}
                          >
                            <ArrowUp size={13} strokeWidth={1.75} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="pc-sd-btn"
                            aria-label={`Move ${sub.name} down`}
                            disabled={busy || subIdx === node.children.length - 1}
                            onClick={() => void moveSibling(subIds, subIdx, 1)}
                          >
                            <ArrowDown size={13} strokeWidth={1.75} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="pc-sd-btn"
                            aria-label={`Rename ${sub.name}`}
                            onClick={() => {
                              setEditingId(sub.id);
                              setEditingName(sub.name);
                            }}
                          >
                            <Pencil size={13} strokeWidth={1.75} aria-hidden="true" />
                          </button>
                          {confirmDeleteId === sub.id ? (
                            <>
                              <button
                                type="button"
                                className="pc-sd-btn is-danger"
                                disabled={busy}
                                onClick={() => void removeCategory(sub.id, sub.name)}
                              >
                                Remove
                              </button>
                              <button type="button" className="pc-sd-btn" onClick={() => setConfirmDeleteId(null)}>
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="pc-sd-btn"
                              aria-label={`Delete ${sub.name}`}
                              onClick={() => setConfirmDeleteId(sub.id)}
                            >
                              <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {addingSubFor === node.id ? (
                  <form
                    onSubmit={(e) => addSub(e, node.id)}
                    style={{ display: "flex", gap: 6, marginTop: 10, paddingLeft: 16, flexWrap: "wrap" }}
                  >
                    <label className="pc-sd-field" style={{ flex: "1 1 180px", margin: 0 }}>
                      <span className="sr-only">Subcategory under {node.name}</span>
                      <input
                        type="text"
                        maxLength={MAX_STALL_CATEGORY_NAME}
                        value={newSub}
                        onChange={(e) => setNewSub(e.target.value)}
                        placeholder={`New subcategory in ${node.name}`}
                        autoComplete="off"
                        autoFocus
                        style={INPUT_STYLE}
                      />
                    </label>
                    <button type="submit" className="pc-sd-btn is-primary" disabled={busy || !newSub.trim()}>
                      Add
                    </button>
                    <button
                      type="button"
                      className="pc-sd-btn"
                      onClick={() => {
                        setAddingSubFor(null);
                        setNewSub("");
                      }}
                    >
                      Cancel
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
