"use client";

import React from "react";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import theme from "./definition";

const LABELS: Record<string, string> = Object.fromEntries(theme.editableSections.map((s) => [s.id, s.label]));

export function Mark({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <EditorSectionMarker sectionId={id} label={LABELS[id] ?? id}>
      {children}
    </EditorSectionMarker>
  );
}
