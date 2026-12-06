import type { ContentDoc } from "./types"

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v)

export function getPath(doc: ContentDoc | null | undefined, key: string): unknown {
  let cur: unknown = doc
  for (const part of key.split(".")) {
    if (!isObj(cur)) return undefined
    cur = cur[part]
  }
  return cur
}

/** Returns a new doc with the value set (or removed when value is undefined). Prunes empty parents. */
export function setPath(doc: ContentDoc, key: string, value: unknown): ContentDoc {
  const parts = key.split(".")
  const root: ContentDoc = { ...doc }
  const walk = (node: Record<string, unknown>, i: number): Record<string, unknown> => {
    const part = parts[i]
    const out = { ...node }
    if (i === parts.length - 1) {
      if (value === undefined) delete out[part]
      else out[part] = value
      return out
    }
    const child = walk(isObj(out[part]) ? (out[part] as Record<string, unknown>) : {}, i + 1)
    if (Object.keys(child).length === 0) delete out[part]
    else out[part] = child
    return out
  }
  return walk(root, 0)
}
