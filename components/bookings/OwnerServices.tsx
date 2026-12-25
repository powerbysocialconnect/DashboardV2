"use client";

import React, { useState } from "react";
import type { BookingServiceCategory } from "@/lib/bookings/types";
import { formatMoneyMinor } from "@/lib/bookings/rules";
import { OwnerMenuSelect, OwnerPhotoUpload, OwnerRowMenu, type MenuOption } from "./OwnerControls";
import { countLabel, currencySymbol, ObIcon, OwnerPageHead, OwnerSearch } from "./OwnerBookingParts";
import type { AskConfirm, ServiceEditorDraft, ServiceWithMeta } from "./OwnerBookingsWorkspace";

const PRICE_TYPE_OPTIONS: MenuOption[] = [
  { value: "fixed", label: "Fixed price" },
  { value: "from", label: "From price" },
  { value: "free", label: "Free" },
];

type Feedback = {
  site: string;
  currency: string;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
  onConfirm: AskConfirm;
  reload: () => Promise<void>;
};

const patchJson = (url: string, body: unknown) =>
  fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function priceText(service: ServiceWithMeta, currency: string): string {
  if (service.price_type === "free") return "Free";
  return `${service.price_type === "from" ? "From " : ""}${formatMoneyMinor(service.price_minor, currency)}`;
}

export function OwnerServicesTab({
  services,
  categories,
  onEdit,
  ...feedback
}: Feedback & {
  services: ServiceWithMeta[];
  categories: BookingServiceCategory[];
  onEdit: (service: ServiceWithMeta | null) => void;
}) {
  const [view, setView] = useState<"list" | "categories" | "reorder">("list");
  if (view === "categories") {
    return <CategoriesView services={services} categories={categories} onBack={() => setView("list")} {...feedback} />;
  }
  if (view === "reorder") {
    return <ReorderView services={services} onBack={() => setView("list")} {...feedback} />;
  }
  return (
    <ServiceList
      services={services}
      categories={categories}
      onEdit={onEdit}
      onCategories={() => setView("categories")}
      onReorder={() => setView("reorder")}
      {...feedback}
    />
  );
}

function ServiceList({
  services,
  categories,
  site,
  currency,
  onEdit,
  onCategories,
  onReorder,
  onError,
  onNotice,
  onConfirm,
  reload,
}: Feedback & {
  services: ServiceWithMeta[];
  categories: BookingServiceCategory[];
  onEdit: (service: ServiceWithMeta | null) => void;
  onCategories: () => void;
  onReorder: () => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");

  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "No category";
  const q = query.trim().toLowerCase();
  const shown = services.filter(
    (s) =>
      (!q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)) &&
      (status === "all" || s.is_active === (status === "active")) &&
      (category === "all" || (s.category_id ?? "none") === category)
  );

  async function setVisible(service: ServiceWithMeta, isActive: boolean) {
    onError(null);
    const res = await patchJson(`/api/dashboard/bookings/services/${service.id}`, { is_active: isActive });
    if (!res.ok) {
      onError("Could not update service visibility.");
      return;
    }
    onNotice(isActive ? `${service.name} is on your booking page.` : `${service.name} is hidden from your booking page.`);
    await reload();
  }

  function removeService(service: ServiceWithMeta) {
    onConfirm({
      title: `Delete ${service.name}?`,
      description: "Existing appointments keep their own copy of this service, so past bookings are not affected.",
      confirmLabel: "Delete service",
      danger: true,
      onConfirm: async () => {
        const res = await fetch(`/api/dashboard/bookings/services/${service.id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Could not delete service.");
        onNotice("Service deleted.");
        await reload();
      },
    });
  }

  return (
    <>
      <OwnerPageHead title="Services" intro="Manage services, pricing and the booking menu." site={site}>
        {services.length > 1 && (
          <button type="button" className="ob-btn-secondary" onClick={onReorder}>
            Reorder
          </button>
        )}
        <button type="button" className="ob-btn" onClick={() => onEdit(null)}>
          <ObIcon name="plus" />
          Add service
        </button>
      </OwnerPageHead>

      <section className="ob-list">
        <div className="ob-list-toolbar">
          <OwnerSearch value={query} onChange={setQuery} label="Search services" />
          <div className="ob-list-filters">
            <OwnerMenuSelect
              value={status}
              options={[
                { value: "all", label: "All statuses" },
                { value: "active", label: "Active" },
                { value: "hidden", label: "Hidden" },
              ]}
              onChange={setStatus}
              ariaLabel="Status"
            />
            {categories.length > 0 && (
              <OwnerMenuSelect
                value={category}
                options={[
                  { value: "all", label: "All categories" },
                  ...categories.map((c) => ({ value: c.id, label: c.name })),
                  { value: "none", label: "No category" },
                ]}
                onChange={setCategory}
                ariaLabel="Category"
              />
            )}
            <button type="button" className="ob-btn-secondary" onClick={onCategories}>
              Categories
            </button>
          </div>
        </div>

        {services.length === 0 ? (
          <div className="ob-empty">
            <strong>No services yet</strong>
            <p>Add the first appointment clients can book.</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="ob-empty">
            <strong>No matching services</strong>
            <p>Try another search or filter.</p>
          </div>
        ) : (
          <>
            <div className="ob-row is-head">
              <div>Service</div>
              <div>Length</div>
              <div>Price</div>
              <div>Status</div>
              <div>Action</div>
            </div>
            {shown.map((s) => (
              <div key={s.id} className="ob-row">
                <div>
                  <button type="button" className="ob-row-title" onClick={() => onEdit(s)}>
                    <strong>{s.name}</strong>
                    <small>
                      {[categoryName(s.category_id), (s.addons ?? []).length > 0 && countLabel(s.addons!.length, "extra")]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </button>
                </div>
                <div>
                  <span className="ob-caption">Length</span>
                  {s.duration_mins} min
                </div>
                <div>
                  <span className="ob-caption">Price</span>
                  {priceText(s, currency)}
                </div>
                <div>
                  <span className="ob-caption">Status</span>
                  <span className={`ob-tag${s.is_active ? " is-green" : ""}`}>{s.is_active ? "Active" : "Hidden"}</span>
                </div>
                <OwnerRowMenu
                  label={`Actions for ${s.name}`}
                  items={[
                    { label: "Edit", onSelect: () => onEdit(s) },
                    { label: s.is_active ? "Hide" : "Show", onSelect: () => setVisible(s, !s.is_active) },
                    ...(s.is_active ? [] : [{ label: "Delete", danger: true, onSelect: () => removeService(s) }]),
                  ]}
                />
              </div>
            ))}
          </>
        )}
        {services.length > 0 && (
          <div className="ob-list-foot">
            {shown.length === services.length
              ? countLabel(services.length, "service")
              : `${shown.length} of ${countLabel(services.length, "service")}`}
          </div>
        )}
      </section>
    </>
  );
}

function CategoriesView({
  services,
  categories,
  site,
  onBack,
  onError,
  onNotice,
  onConfirm,
  reload,
}: Feedback & { services: ServiceWithMeta[]; categories: BookingServiceCategory[]; onBack: () => void }) {
  const [draft, setDraft] = useState<{ id: string | null; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft?.name.trim() || busy) return;
    setBusy(true);
    onError(null);
    const name = draft.name.trim();
    const res = draft.id
      ? await patchJson(`/api/dashboard/bookings/categories/${draft.id}`, { name })
      : await fetch("/api/dashboard/bookings/services", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "category", name }),
        });
    setBusy(false);
    if (!res.ok) {
      onError(draft.id ? "Could not rename category." : "Could not add category.");
      return;
    }
    onNotice(draft.id ? "Category renamed." : "Category added.");
    setDraft(null);
    await reload();
  }

  const form = draft && (
    <form className="ob-inline-form" onSubmit={save}>
      <label className="ob-field">
        <span>Category name</span>
        <input
          className="ob-input"
          autoFocus
          required
          maxLength={80}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </label>
      <div className="ob-actions">
        <button type="submit" className="ob-btn" disabled={busy}>
          {draft.id ? "Save name" : "Add category"}
        </button>
        <button type="button" className="ob-btn-secondary" onClick={() => setDraft(null)}>
          Cancel
        </button>
      </div>
    </form>
  );

  return (
    <>
      <OwnerPageHead
        title="Categories"
        intro="Organise the services shown on your booking menu."
        site={site}
        back={{ label: "Services", onClick: onBack }}
      >
        <button type="button" className="ob-btn" onClick={() => setDraft({ id: null, name: "" })}>
          <ObIcon name="plus" />
          Add category
        </button>
      </OwnerPageHead>
      <section className="ob-card">
        <h2>Booking menu categories</h2>
        <p className="ob-section-lead">
          Removing a category leaves its services in the booking menu without a category.
        </p>
        {draft && !draft.id && form}
        {categories.length === 0 && !draft && (
          <div className="ob-empty">
            <strong>No categories yet</strong>
            <p>Services show as one list until you add a category.</p>
          </div>
        )}
        {categories.map((cat) =>
          draft?.id === cat.id ? (
            <div key={cat.id}>{form}</div>
          ) : (
            <div key={cat.id} className="ob-entry">
              <span>
                <strong>{cat.name}</strong>
                <small>{countLabel(services.filter((s) => s.category_id === cat.id).length, "service")}</small>
              </span>
              <span className="ob-entry-actions">
                <button
                  type="button"
                  className="ob-btn-secondary ob-btn-small"
                  onClick={() => setDraft({ id: cat.id, name: cat.name })}
                >
                  Rename
                </button>
                <button
                  type="button"
                  className="ob-btn-secondary ob-btn-small"
                  onClick={() =>
                    onConfirm({
                      title: `Remove ${cat.name}?`,
                      description: "Its services stay on your booking menu without a category.",
                      confirmLabel: "Remove category",
                      danger: true,
                      onConfirm: async () => {
                        const res = await fetch(`/api/dashboard/bookings/categories/${cat.id}`, { method: "DELETE" });
                        if (!res.ok) throw new Error("Could not remove category.");
                        onNotice("Category removed.");
                        await reload();
                      },
                    })
                  }
                >
                  Remove
                </button>
              </span>
            </div>
          )
        )}
      </section>
    </>
  );
}

function ReorderView({
  services,
  site,
  onBack,
  onError,
  onNotice,
  reload,
}: Feedback & { services: ServiceWithMeta[]; onBack: () => void }) {
  const [order, setOrder] = useState(services);
  const [busy, setBusy] = useState(false);

  function shift(index: number, delta: number) {
    const next = [...order];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    setOrder(next);
  }

  async function save() {
    setBusy(true);
    onError(null);
    const results = await Promise.all(
      order.map((s, index) =>
        s.sort_order === index
          ? { ok: true }
          : patchJson(`/api/dashboard/bookings/services/${s.id}`, { sort_order: index })
      )
    );
    setBusy(false);
    await reload();
    if (results.some((r) => !r.ok)) {
      onError("Could not save the whole order. Please check it and try again.");
      return;
    }
    onNotice("Menu order saved.");
    onBack();
  }

  return (
    <>
      <OwnerPageHead
        title="Reorder services"
        intro="Choose the order clients see on your booking page."
        site={site}
        back={{ label: "Services", onClick: onBack }}
      >
        <button type="button" className="ob-btn-secondary" onClick={onBack}>
          Discard
        </button>
        <button type="button" className="ob-btn" disabled={busy} onClick={save}>
          Save order
        </button>
      </OwnerPageHead>
      <section className="ob-card">
        <h2>Booking menu order</h2>
        <p className="ob-section-lead">Use Up and Down to change which service appears first.</p>
        {order.map((s, index) => (
          <div key={s.id} className="ob-entry">
            <span>
              <strong>
                {index + 1}. {s.name}
              </strong>
            </span>
            <span className="ob-entry-actions">
              <button
                type="button"
                className="ob-btn-secondary ob-btn-small"
                disabled={index === 0}
                aria-label={`Move ${s.name} up`}
                onClick={() => shift(index, -1)}
              >
                Up
              </button>
              <button
                type="button"
                className="ob-btn-secondary ob-btn-small"
                disabled={index === order.length - 1}
                aria-label={`Move ${s.name} down`}
                onClick={() => shift(index, 1)}
              >
                Down
              </button>
            </span>
          </div>
        ))}
      </section>
    </>
  );
}

export function OwnerServiceEditor({
  draft,
  onDraft,
  categoryOptions,
  currency,
  storeId,
  onSubmit,
  onDiscard,
}: {
  draft: ServiceEditorDraft;
  onDraft: (draft: ServiceEditorDraft) => void;
  categoryOptions: MenuOption[];
  currency: string;
  storeId?: string;
  onSubmit: (e: React.FormEvent) => void;
  onDiscard: () => void;
}) {
  const [openPerson, setOpenPerson] = useState<string | null>(null);
  const symbol = currencySymbol(currency);
  const set = (patch: Partial<ServiceEditorDraft>) => onDraft({ ...draft, ...patch });
  const setAddon = (index: number, patch: Partial<ServiceEditorDraft["addons"][number]>) =>
    set({ addons: draft.addons.map((a, i) => (i === index ? { ...a, ...patch } : a)) });
  const setPerson = (staffId: string, patch: Partial<ServiceEditorDraft["staff_overrides"][number]>) =>
    set({ staff_overrides: draft.staff_overrides.map((o) => (o.staff_id === staffId ? { ...o, ...patch } : o)) });

  const personLine = (person: ServiceEditorDraft["staff_overrides"][number]) => {
    if (!person.enabled) return "Doesn't offer this service";
    const amount = Number(person.price_pounds || draft.price_pounds || 0);
    const price = draft.price_type === "free" ? "Free" : formatMoneyMinor(Math.round(amount * 100), currency);
    const custom = person.price_pounds.trim() !== "" || person.duration_mins.trim() !== "";
    return `${price} · ${person.duration_mins || draft.duration_mins} min · ${custom ? "Custom" : "Uses service default"}`;
  };

  return (
    <form onSubmit={onSubmit}>
      <OwnerPageHead
        title={draft.id ? "Edit service" : "Add service"}
        intro="Service details shown on your website."
        back={{ label: "Services", onClick: onDiscard }}
      >
        <button type="button" className="ob-btn-secondary" onClick={onDiscard}>
          Discard
        </button>
        <button type="submit" className="ob-btn">
          Save service
        </button>
      </OwnerPageHead>

      <div className="ob-editor">
        <div className="ob-stack">
          <section className="ob-card ob-stack">
            <h2>Service details</h2>
            <div className="ob-form-grid">
              <label className="ob-field">
                <span>Service name</span>
                <input className="ob-input" required value={draft.name} onChange={(e) => set({ name: e.target.value })} />
              </label>
              <div className="ob-field">
                <span>Category</span>
                <OwnerMenuSelect
                  value={draft.category_id}
                  options={categoryOptions}
                  onChange={(category_id) => set({ category_id })}
                  ariaLabel="Category"
                />
              </div>
              <label className="ob-field ob-full">
                <span>Description</span>
                <textarea
                  className="ob-textarea"
                  value={draft.description}
                  placeholder="What is included in this appointment"
                  onChange={(e) => set({ description: e.target.value })}
                />
              </label>
              <div className="ob-field ob-full">
                <span>Service photo</span>
                <OwnerPhotoUpload
                  value={draft.image_url}
                  onChange={(image_url) => set({ image_url })}
                  recommendedSize="1200 × 900 px · 4:3"
                  safeZone="Keep the subject inside the centre 80%. PNG, JPG or WEBP up to 5 MB."
                  alt={draft.name || "Service photo"}
                  aspect="landscape"
                  storeId={storeId}
                />
              </div>
            </div>
          </section>

          <section className="ob-card ob-stack">
            <div>
              <h2>Pricing and time</h2>
              <p className="ob-section-lead">Prep and clean-up reserve extra time on the calendar.</p>
            </div>
            <div className="ob-form-grid is-three">
              <div className="ob-field">
                <span>Price type</span>
                <OwnerMenuSelect
                  value={draft.price_type}
                  options={PRICE_TYPE_OPTIONS}
                  onChange={(v) => set({ price_type: v as ServiceEditorDraft["price_type"] })}
                  ariaLabel="Price type"
                />
              </div>
              {draft.price_type !== "free" && (
                <label className="ob-field">
                  <span>Price ({symbol})</span>
                  <input
                    className="ob-input"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={0}
                    required
                    value={draft.price_pounds}
                    onChange={(e) => set({ price_pounds: e.target.value })}
                  />
                </label>
              )}
              <label className="ob-field">
                <span>Length (minutes)</span>
                <input
                  className="ob-input"
                  type="number"
                  min={5}
                  max={720}
                  required
                  value={draft.duration_mins || ""}
                  onChange={(e) => set({ duration_mins: Number(e.target.value) })}
                />
              </label>
              <label className="ob-field">
                <span>Prep before (minutes)</span>
                <input
                  className="ob-input"
                  type="number"
                  min={0}
                  max={180}
                  value={draft.buffer_before_mins}
                  onChange={(e) => set({ buffer_before_mins: Number(e.target.value) })}
                />
              </label>
              <label className="ob-field">
                <span>Clean-up after (minutes)</span>
                <input
                  className="ob-input"
                  type="number"
                  min={0}
                  max={180}
                  value={draft.buffer_after_mins}
                  onChange={(e) => set({ buffer_after_mins: Number(e.target.value) })}
                />
              </label>
            </div>
          </section>

          <section className="ob-card">
            <h2>Extras</h2>
            <p className="ob-section-lead" style={{ marginBottom: 12 }}>
              Optional extras can increase the price and appointment length.
            </p>
            {draft.addons.map((addon, index) => (
              <div key={index} className="ob-extra">
                <div className="ob-extra-head">
                  <strong>Extra {index + 1}</strong>
                  <button
                    type="button"
                    className="ob-btn-secondary ob-btn-square ob-btn-small"
                    aria-label={`Remove extra ${index + 1}`}
                    onClick={() => set({ addons: draft.addons.filter((_, i) => i !== index) })}
                  >
                    <ObIcon name="close" size={14} />
                  </button>
                </div>
                <div className="ob-form-grid is-three">
                  <label className="ob-field">
                    <span>Name</span>
                    <input
                      className="ob-input"
                      value={addon.name}
                      placeholder="Gloss treatment"
                      onChange={(e) => setAddon(index, { name: e.target.value })}
                    />
                  </label>
                  <label className="ob-field">
                    <span>Extra price ({symbol})</span>
                    <input
                      className="ob-input"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min={0}
                      value={addon.extra_price_pounds}
                      onChange={(e) => setAddon(index, { extra_price_pounds: e.target.value })}
                    />
                  </label>
                  <label className="ob-field">
                    <span>Extra time (minutes)</span>
                    <input
                      className="ob-input"
                      type="number"
                      min={0}
                      value={addon.extra_duration_mins}
                      onChange={(e) => setAddon(index, { extra_duration_mins: Number(e.target.value) })}
                    />
                  </label>
                </div>
              </div>
            ))}
            <button
              type="button"
              className="ob-btn-secondary"
              style={{ marginTop: draft.addons.length ? 12 : 0 }}
              onClick={() =>
                set({
                  addons: [...draft.addons, { name: "", extra_duration_mins: 0, extra_price_pounds: "", is_active: true }],
                })
              }
            >
              <ObIcon name="plus" size={14} />
              {draft.addons.length ? "Add another extra" : "Add an extra"}
            </button>
          </section>
        </div>

        <div className="ob-stack">
          <section className="ob-card ob-stack">
            <div>
              <h2>Visibility</h2>
              <p className="ob-section-lead">Hidden services stay available for existing bookings.</p>
            </div>
            <div className="ob-field">
              <span>Online booking status</span>
              <OwnerMenuSelect
                value={draft.is_active ? "active" : "hidden"}
                options={[
                  { value: "active", label: "Active" },
                  { value: "hidden", label: "Hidden" },
                ]}
                onChange={(v) => set({ is_active: v === "active" })}
                ariaLabel="Online booking status"
              />
            </div>
          </section>

          {draft.staff_overrides.length > 0 && (
            <section className="ob-card">
              <h2>Per-person prices and time</h2>
              <p className="ob-section-lead">Choose who offers this service, and change their price or length.</p>
              {draft.staff_overrides.map((person) => (
                <div key={person.staff_id} className="ob-person-price">
                  <div className="ob-entry">
                    <span>
                      <strong>{person.staff_name}</strong>
                      <small>{personLine(person)}</small>
                    </span>
                    <button
                      type="button"
                      className={`ob-btn-secondary ob-btn-small${openPerson === person.staff_id ? " is-active" : ""}`}
                      aria-expanded={openPerson === person.staff_id}
                      onClick={() => setOpenPerson(openPerson === person.staff_id ? null : person.staff_id)}
                    >
                      {openPerson === person.staff_id ? "Done" : "Edit"}
                    </button>
                  </div>
                  {openPerson === person.staff_id && (
                    <div className="ob-inline-form">
                      <label className="ob-check">
                        <input
                          type="checkbox"
                          checked={person.enabled}
                          onChange={(e) => setPerson(person.staff_id, { enabled: e.target.checked })}
                        />
                        <span>Offers this service</span>
                      </label>
                      {person.enabled && (
                        <>
                          <div className="ob-form-grid">
                            <label className="ob-field">
                              <span>Price ({symbol})</span>
                              <input
                                className="ob-input"
                                type="number"
                                inputMode="decimal"
                                step="0.01"
                                min={0}
                                disabled={draft.price_type === "free"}
                                placeholder={draft.price_type === "free" ? "Free" : draft.price_pounds}
                                value={person.price_pounds}
                                onChange={(e) => setPerson(person.staff_id, { price_pounds: e.target.value })}
                              />
                            </label>
                            <label className="ob-field">
                              <span>Length (minutes)</span>
                              <input
                                className="ob-input"
                                type="number"
                                min={5}
                                max={720}
                                placeholder={String(draft.duration_mins)}
                                value={person.duration_mins}
                                onChange={(e) => setPerson(person.staff_id, { duration_mins: e.target.value })}
                              />
                            </label>
                          </div>
                          <button
                            type="button"
                            className="ob-btn-secondary ob-btn-small"
                            onClick={() => setPerson(person.staff_id, { price_pounds: "", duration_mins: "" })}
                          >
                            Use service default
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </form>
  );
}
