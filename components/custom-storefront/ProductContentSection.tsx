"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { ChevronDown } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ContentFieldsForm } from "./ContentFieldsForm"
import { renderContentField } from "./FieldEditors"
import { getContentSchema } from "@/lib/custom-storefront/registry"
import type { ContentDoc, FieldIssue } from "@/lib/custom-storefront/types"

type StoreLike = { id: string; current_plan_name?: string | null } | null | undefined
type Other = { id: string; name: string }

export interface ProductContentState {
  /** False for every store without a content schema: render nothing, call nothing. */
  enabled: boolean
  schema: ReturnType<typeof getContentSchema>
  storeId: string
  value: ContentDoc
  /** The content as it was loaded, or as last saved. */
  saved: ContentDoc
  setValue: (v: ContentDoc) => void
  issues: FieldIssue[]
  defaults: ContentDoc
  products: Other[]
  loaded: boolean
  /** Saves through the validated server route. Returns true when saved or when there is nothing to save. */
  save: (productId: string) => Promise<{ ok: boolean; message?: string }>
}

/** State + server calls for the per-product custom content. Inert for stores without a schema. */
export function useProductContent(store: StoreLike, productId?: string): ProductContentState {
  const schema = useMemo(() => (store ? getContentSchema(store) : null), [store])
  const storeId = store?.id ?? ""
  const enabled = Boolean(schema)
  const [value, setValue] = useState<ContentDoc>({})
  const [saved, setSaved] = useState<ContentDoc>({})
  const [issues, setIssues] = useState<FieldIssue[]>([])
  const [defaults, setDefaults] = useState<ContentDoc>({})
  const [products, setProducts] = useState<Other[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let active = true
    ;(async () => {
      try {
        const url = productId
          ? `/api/dashboard/stores/${storeId}/products/${productId}/custom-content`
          : `/api/dashboard/stores/${storeId}/custom-content?withProducts=1`
        const res = await fetch(url)
        const json = await res.json()
        if (!active || !res.ok) return
        if (productId) {
          setValue((json.content ?? {}) as ContentDoc)
          setSaved((json.content ?? {}) as ContentDoc)
          setDefaults((json.defaults ?? {}) as ContentDoc)
        } else {
          setDefaults((json.content ?? {}) as ContentDoc)
        }
        setProducts((json.products ?? []) as Other[])
        setLoaded(true)
      } catch {
        // The section still works; defaults just are not previewed.
        if (active) setLoaded(true)
      }
    })()
    return () => {
      active = false
    }
  }, [enabled, storeId, productId])

  const save = useCallback(
    async (id: string) => {
      if (!enabled) return { ok: true }
      // Nothing was loaded for an existing product: do not overwrite it with an empty document.
      if (productId && !loaded) return { ok: true }
      const res = await fetch(`/api/dashboard/stores/${storeId}/products/${id}/custom-content`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: value }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        setIssues([])
        setSaved(value)
        return { ok: true }
      }
      if (res.status === 422 && Array.isArray(json.issues)) setIssues(json.issues as FieldIssue[])
      return { ok: false, message: (json.issues?.[0]?.message as string | undefined) || json.error || "Could not save page content" }
    },
    [enabled, storeId, value, productId, loaded]
  )

  return { enabled, schema, storeId, value, saved, setValue, issues, defaults, products, loaded, save }
}

/** Colour values typed into the product's option groups ("Colour"/"Color"), de-duplicated, in order. */
export function colourValues(groups: { name?: string; values?: { value?: string }[] }[] | undefined): string[] {
  const group = (groups ?? []).find((g) => /^colou?rs?$/i.test((g.name ?? "").trim()))
  const out: string[] = []
  for (const v of group?.values ?? []) {
    const name = (v.value ?? "").trim()
    if (name && !out.includes(name)) out.push(name)
  }
  return out
}

/** Collapsible "Driptonia page content" card for Add/Edit Product. Renders nothing for other stores. */
export function ProductContentSection({ state, colours, title }: { state: ProductContentState; colours: string[]; title?: string }) {
  const [open, setOpen] = useState(false)
  if (!state.enabled || !state.schema) return null
  const heading = title ?? `${state.schema.label} page content`
  return (
    <Card data-testid="custom-content-section">
      <CardHeader>
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex min-h-11 w-full items-center justify-between text-left">
          <div>
            <CardTitle className="text-lg">{heading}</CardTitle>
            <CardDescription>Badge, swatches, tab text, size guide and related products shown on this product&apos;s page.</CardDescription>
          </div>
          <ChevronDown className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </CardHeader>
      {open && (
        <CardContent>
          <ContentFieldsForm
            fields={state.schema.product}
            value={state.value}
            onChange={state.setValue}
            issues={state.issues}
            storeId={state.storeId}
            defaults={state.defaults}
            renderField={(field, ctx) => renderContentField(field, ctx, { storeId: state.storeId, colours, products: state.products })}
          />
        </CardContent>
      )}
    </Card>
  )
}
