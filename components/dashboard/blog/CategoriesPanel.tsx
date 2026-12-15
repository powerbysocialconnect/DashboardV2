"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import { BLOG_LIMITS, type CategoryRow } from "@/lib/blog/model";

export default function CategoriesPanel({
  categories,
  busy,
  onAdd,
  onRename,
  onDelete,
}: {
  categories: CategoryRow[];
  busy: boolean;
  onAdd: (name: string) => Promise<boolean>;
  onRename: (id: string, name: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  return (
    <section className={`${ui.panel} space-y-4 p-4 sm:p-6`} aria-labelledby="blog-categories">
      <div>
        <h2 id="blog-categories" className={ui.subheading}>
          Categories
        </h2>
        <p className={`mt-1 text-sm ${ui.muted}`}>Group posts so visitors can find them. Deleting a category keeps its posts.</p>
      </div>

      {categories.length > 0 && (
        <ul className="divide-y divide-[#E5E0DA]">
          {categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 py-2">
              {renaming === c.id ? (
                <form
                  className="flex flex-1 basis-56 gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await onRename(c.id, renameValue)) setRenaming(null);
                  }}
                >
                  <input
                    aria-label={`New name for ${c.name}`}
                    className={ui.input}
                    maxLength={BLOG_LIMITS.category}
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    autoFocus
                  />
                  <button type="submit" className={ui.button} disabled={busy} aria-label="Save name">
                    <Check aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button type="button" className={ui.button} onClick={() => setRenaming(null)} aria-label="Cancel">
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <>
                  <span className="min-w-0 flex-1 basis-40 truncate">{c.name}</span>
                  <button
                    type="button"
                    className={ui.button}
                    onClick={() => {
                      setRenaming(c.id);
                      setRenameValue(c.name);
                    }}
                    aria-label={`Rename ${c.name}`}
                  >
                    <Pencil aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button type="button" className={ui.button} disabled={busy} onClick={() => void onDelete(c.id)} aria-label={`Delete ${c.name}`}>
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (name.trim() && (await onAdd(name))) setName("");
        }}
      >
        <input
          aria-label="New category name"
          placeholder="New category"
          className={ui.input}
          maxLength={BLOG_LIMITS.category}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className={ui.button} disabled={busy || !name.trim()}>
          <Plus aria-hidden="true" className="h-4 w-4" />
          Add
        </button>
      </form>
    </section>
  );
}
