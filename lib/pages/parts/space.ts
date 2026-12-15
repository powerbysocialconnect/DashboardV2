import { MoveVertical } from "lucide-react";
import type { PageSection } from "@/types/database";
import type { PartDef } from "./types";
import { cleanLook } from "./look";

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
    const h = Number(raw.height);
    const out: Record<string, unknown> = {
      id: raw.id,
      type: "spacer",
      height: (SPACE_HEIGHTS as readonly number[]).includes(h) ? h : 48,
    };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    return out as unknown as PageSection;
  },
};
