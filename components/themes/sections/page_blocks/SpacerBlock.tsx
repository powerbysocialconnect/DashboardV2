"use client";

import type { PageSection } from "@/types/database";

export function SpacerSection({ section }: { section: PageSection & Record<string, any> }) {
  return <div style={{ height: `${section.height || 64}px` }} />;
}
