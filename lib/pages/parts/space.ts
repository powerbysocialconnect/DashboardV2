import { MoveVertical } from "lucide-react";
import type { PageSection } from "@/types/database";
import type { PartDef } from "./types";
import { applyLook } from "./look";

export const SPACE_HEIGHTS = [24, 48, 96] as const;

export const spacePart: PartDef = {
  kind: "space",
  name: "Space",
  hint: "Empty room between two parts.",
  icon: MoveVertical,
  sectionType: "spacer",
  defaults(id) {
    return { id, type: "spacer", height: 48 } as PageSection;
  },
  clean(raw) {
    const out: Record<string, unknown> = { ...raw, type: "spacer" };
    // A missing height stays missing (the storefront has its own default for that).
    if (raw.height !== undefined) {
      const h = Number(raw.height);
      out.height = (SPACE_HEIGHTS as readonly number[]).includes(h) ? h : 48;
    }
    applyLook(out, raw);
    return out as unknown as PageSection;
  },
};
