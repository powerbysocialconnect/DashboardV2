"use client"

import type { ReactNode } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { getPath, setPath } from "@/lib/custom-storefront/paths"
import type { ContentDoc, Field, FieldIssue, LinkItem } from "@/lib/custom-storefront/types"

export interface ContentFieldsFormProps {
  fields: Field[]
  value: ContentDoc
  onChange: (next: ContentDoc) => void
  issues?: FieldIssue[]
  disabled?: boolean
  storeId: string
  /**
   * Product form only: the store defaults. A field with `inheritGroup` shows a "Use store default" toggle;
   * while ON the key is absent from `value` and the default is previewed greyed out.
   */
  defaults?: ContentDoc
  /** Slot for field types a host page renders itself (richtext/image/table/swatchMap/productPicker). */
  renderField?: (field: Field, ctx: { value: unknown; set: (v: unknown) => void; error?: string; disabled?: boolean }) => ReactNode
}

/**
 * Draws a form from a Field[] (store-wide page and the per-product section share it).
 * Skeleton: text, textarea, checklist, select, linkList are built in. Other types go through `renderField`
 * until their editors land.
 */
export function ContentFieldsForm({ fields, value, onChange, issues = [], disabled, defaults, renderField }: ContentFieldsFormProps) {
  const errorFor = (key: string) => issues.find((i) => i.key === key)?.message
  const set = (key: string, v: unknown) => onChange(setPath(value, key, v))
  const groups = new Map<string, Field[]>()
  for (const f of fields) if (f.inheritGroup) groups.set(f.inheritGroup, [...(groups.get(f.inheritGroup) ?? []), f])

  const rendered = new Set<string>()
  return (
    <div className="space-y-5">
      {fields.map((field) => {
        const group = field.inheritGroup
        if (group) {
          if (rendered.has(group)) return null
          rendered.add(group)
          const members = groups.get(group) ?? [field]
          const inheriting = members.every((m) => getPath(value, m.key) === undefined)
          return (
            <fieldset key={group} className="rounded-lg border p-4" disabled={disabled}>
              <legend className="px-1 text-sm font-medium">{members[0].label.split(":")[0]}</legend>
              <label className="mb-3 flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={inheriting}
                  onChange={(e) => {
                    let next = value
                    for (const m of members) {
                      next = e.target.checked ? setPath(next, m.key, undefined) : setPath(next, m.key, getPath(defaults, m.inheritsFrom ?? m.key) ?? (m.type === "checklist" ? [] : ""))
                    }
                    onChange(next)
                  }}
                />
                Use store default
              </label>
              <div className={inheriting ? "pointer-events-none opacity-50" : ""} aria-disabled={inheriting}>
                {members.map((m) => (
                  <FieldInput key={m.key} field={m} value={inheriting ? getPath(defaults, m.inheritsFrom ?? m.key) : getPath(value, m.key)} set={(v) => set(m.key, v)} error={errorFor(m.key)} disabled={disabled || inheriting} renderField={renderField} />
                ))}
              </div>
            </fieldset>
          )
        }
        return <FieldInput key={field.key} field={field} value={getPath(value, field.key)} set={(v) => set(field.key, v)} error={errorFor(field.key)} disabled={disabled} renderField={renderField} />
      })}
    </div>
  )
}

function FieldInput({ field, value, set, error, disabled, renderField }: { field: Field; value: unknown; set: (v: unknown) => void; error?: string; disabled?: boolean; renderField?: ContentFieldsFormProps["renderField"] }) {
  const id = `cf-${field.key.replace(/\./g, "-")}`
  const custom = renderField?.(field, { value, set, error, disabled })
  const body = custom ?? builtIn(field, id, value, set, disabled)
  const text = typeof value === "string" ? value.length : undefined
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{field.label}</Label>
      {body}
      <div className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span>{field.help}</span>
        {field.max && (field.type === "text" || field.type === "textarea") && text !== undefined && <span>{text}/{field.max}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

function builtIn(field: Field, id: string, value: unknown, set: (v: unknown) => void, disabled?: boolean): ReactNode {
  switch (field.type) {
    case "text":
      return <Input id={id} value={(value as string) ?? ""} maxLength={field.max} disabled={disabled} onChange={(e) => set(e.target.value)} />
    case "textarea":
      return <Textarea id={id} value={(value as string) ?? ""} maxLength={field.max} disabled={disabled} onChange={(e) => set(e.target.value)} />
    case "checklist": {
      const items = (value as string[] | undefined) ?? []
      return (
        <div className="space-y-2">
          {items.map((item, i) => (
            <div key={i} className="flex gap-2">
              <Input aria-label={`${field.label} ${i + 1}`} value={item} disabled={disabled} onChange={(e) => set(items.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" className="min-h-11 px-3 text-sm underline" disabled={disabled} onClick={() => set(items.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          <button type="button" className="min-h-11 text-sm underline" disabled={disabled || items.length >= (field.max ?? 8)} onClick={() => set([...items, ""])}>Add item</button>
        </div>
      )
    }
    case "select":
      return (
        <select id={id} className="h-11 w-full rounded-md border bg-background px-3 text-sm" value={(value as string) ?? ""} disabled={disabled} onChange={(e) => set(e.target.value || undefined)}>
          <option value="">Default</option>
          {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )
    case "linkList": {
      const links = (value as LinkItem[] | undefined) ?? []
      return (
        <div className="space-y-2">
          {links.map((l, i) => (
            <div key={i} className="flex flex-wrap gap-2">
              <Input aria-label={`Link ${i + 1} label`} className="flex-1 min-w-[8rem]" value={l.label} disabled={disabled} onChange={(e) => set(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <Input aria-label={`Link ${i + 1} address`} className="flex-1 min-w-[8rem]" value={l.href} disabled={disabled} onChange={(e) => set(links.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)))} />
              <button type="button" className="min-h-11 px-3 text-sm underline" disabled={disabled} onClick={() => set(links.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          <button type="button" className="min-h-11 text-sm underline" disabled={disabled || links.length >= (field.max ?? 8)} onClick={() => set([...links, { label: "", href: "" }])}>Add link</button>
        </div>
      )
    }
    default:
      return <p className="text-sm text-muted-foreground">Editor for “{field.type}” fields is provided by the host page.</p>
  }
}
